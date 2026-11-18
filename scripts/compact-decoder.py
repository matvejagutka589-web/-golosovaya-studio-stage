"""Build the browser decoder from the pinned, unmodified upstream ONNX file."""

import argparse
import hashlib
import re
from collections import deque
from pathlib import Path

import onnx
from onnx import AttributeProto, external_data_helper, numpy_helper

SOURCE_SHA256 = "4bc107a9996b313f5d1a094cdbccd9afaa20e6be596170eac74d8b0d903f1663"
WEIGHT_PATH = "decoder-source.bin"
PROJECTION = re.compile(r"/final_proj(?:_\d+)?/Conv")


def subgraphs(node):
    for attribute in node.attribute:
        if attribute.type == AttributeProto.GRAPH:
            yield attribute.g
        if attribute.type == AttributeProto.GRAPHS:
            yield from attribute.graphs


def replace_values(graph, replacements):
    for node in graph.node:
        for index, name in enumerate(node.input):
            node.input[index] = replacements.get(name, name)
        for child in subgraphs(node):
            replace_values(child, replacements)
    for output in graph.output:
        output.name = replacements.get(output.name, output.name)


def captures(graph):
    defined = {tensor.name for tensor in (*graph.initializer, *graph.input)}
    used = {tensor.name for tensor in graph.output}
    for node in graph.node:
        defined.update(node.output)
        used.update(node.input)
        for child in subgraphs(node):
            used.update(captures(child))
    return used - defined - {""}


def prune(graph):
    producers = {name: index for index, node in enumerate(graph.node) for name in node.output if name}
    needed = set()
    visited = set()
    queue = deque(output.name for output in graph.output)
    while queue:
        name = queue.popleft()
        if not name or name in visited:
            continue
        visited.add(name)
        index = producers.get(name)
        if index is None or index in needed:
            continue
        needed.add(index)
        node = graph.node[index]
        queue.extend(node.input)
        for child in subgraphs(node):
            queue.extend(captures(child))

    for index in reversed(range(len(graph.node))):
        if index not in needed:
            del graph.node[index]
    for index in reversed(range(len(graph.initializer))):
        if graph.initializer[index].name not in visited:
            del graph.initializer[index]
    for index in reversed(range(len(graph.value_info))):
        if graph.value_info[index].name not in visited:
            del graph.value_info[index]


def compact(graph):
    steps = [
        (graph.node[index + 6], graph.node[index + 7])
        for index, node in enumerate(graph.node)
        if PROJECTION.fullmatch(node.name)
    ]
    if len(steps) != 10:
        raise ValueError("Expected ten Euler steps in the source decoder.")

    weights = {tensor.name: tensor for tensor in graph.initializer}
    replacements = {}
    for index in range(0, len(steps), 2):
        update, state = steps[index]
        next_update, next_state = steps[index + 1]
        if (
            update.op_type != "Mul" or next_update.op_type != "Mul"
            or state.op_type != "Add" or next_state.op_type != "Add"
            or list(state.input[1:]) != list(update.output)
            or list(next_state.input) != [state.output[0], next_update.output[0]]
        ):
            raise ValueError("Unexpected Euler step structure.")
        # Use the derivative at the start of each two-step interval.
        first = numpy_helper.to_array(weights[update.input[0]])
        second = numpy_helper.to_array(weights[next_update.input[0]])
        name = f"compact_time_step_{index}"
        graph.initializer.append(numpy_helper.from_array(first + second, name))
        update.input[0] = name
        replacements[next_state.output[0]] = state.output[0]

    replace_values(graph, replacements)
    prune(graph)
    if sum(bool(PROJECTION.fullmatch(node.name)) for node in graph.node) != 5:
        raise ValueError("Expected five Euler steps in the compact decoder.")


def externalize_weights(graph, source):
    offsets = {}
    for tensor in graph.initializer:
        data = tensor.raw_data
        if len(data) < 1024:
            continue
        offset = offsets.get(data)
        if offset is None:
            offset = source.find(data)
            if offset == -1:
                raise ValueError(f"Cannot find original bytes for {tensor.name}.")
            offsets[data] = offset
        external_data_helper.set_external_data(tensor, WEIGHT_PATH, offset, len(data))
        tensor.ClearField("raw_data")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--embedded", type=Path, help="Optional model with inline weights for testing.")
    args = parser.parse_args()
    source = args.source.read_bytes()
    if hashlib.sha256(source).hexdigest() != SOURCE_SHA256:
        raise ValueError("Source decoder differs from the expected upstream revision.")
    model = onnx.load_model_from_string(source)
    compact(model.graph)
    if args.embedded:
        onnx.save_model(model, args.embedded)
    externalize_weights(model.graph, source)
    args.output.write_bytes(model.SerializeToString())
    print(f"{len(model.graph.node)} nodes, {args.output.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
