"""Contract checks without downloading the model or sending audio off-device."""

import io
import os
import sys
import unittest
import wave

import numpy as np
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(__file__))
import app


class FakeModel:
    def generate_voice_clone(self, **kwargs):
        assert kwargs["language"] == "Russian"
        assert kwargs["x_vector_only_mode"] is False
        assert kwargs["ref_text"] == "Это точная запись образца."
        return [np.zeros(2400, dtype=np.float32)], 24000


def wav(sample_rate=24000):
    data = io.BytesIO()
    with wave.open(data, "wb") as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(sample_rate)
        output.writeframes(bytes(sample_rate * 5 * 2))
    return data.getvalue()


class ServiceContract(unittest.TestCase):
    def setUp(self):
        app.SECRET = "test-internal-token-with-at-least-32-characters"
        app.model = FakeModel()
        self.client = TestClient(app.app)

    def test_private_audio_and_reference_validation(self):
        form = {"text": "Проверка русской речи.", "referenceText": "Это точная запись образца."}
        files = {"audio": ("reference.wav", wav(), "audio/wav")}
        response = self.client.post("/synthesize", data=form, files=files)
        self.assertEqual(response.status_code, 401)
        response = self.client.post("/synthesize", data=form, files={"audio": ("reference.wav", wav(16000), "audio/wav")}, headers={"X-Inference-Token": app.SECRET})
        self.assertEqual(response.status_code, 400)
        response = self.client.post("/synthesize", data=form, files=files, headers={"X-Inference-Token": app.SECRET})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["content-type"], "audio/wav")
        self.assertEqual(response.content[:4], b"RIFF")


if __name__ == "__main__":
    unittest.main()
