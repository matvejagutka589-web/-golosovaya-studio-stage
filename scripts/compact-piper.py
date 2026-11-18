"""Pack the large Piper weight tensors as float16, with float32 inference."""

import argparse
from pathlib import Path

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("source", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()

model = onnx.load_model(args.source)
casts = []
for tensor in model.graph.initializer:
    if tensor.data_type != TensorProto.FLOAT or len(tensor.raw_data) < 4096:
        continue
    # Retain small constants and all original operators in their original types.
    weights = numpy_helper.to_array(tensor)
    packed = weights.astype(np.float16)
    if not np.isfinite(packed).all():
        continue
    name = tensor.name
    tensor.CopyFrom(numpy_helper.from_array(packed, name + ".fp16_pack"))
    casts.append(helper.make_node("Cast", [tensor.name], [name], to=TensorProto.FLOAT))

original_nodes = list(model.graph.node)
del model.graph.node[:]
model.graph.node.extend(casts + original_nodes)
onnx.checker.check_model(model)
args.output.write_bytes(model.SerializeToString())
print(f"{len(casts)} packed weights, {args.output.stat().st_size:,} bytes")
