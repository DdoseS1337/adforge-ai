"""Модель наголосів naholos (PyTorch) -> один файл ONNX, учетверо легший. Запускає Dockerfile.

Перетворенню треба до 7 ГБ пам'яті.
"""
import os
import sys

import torch
from huggingface_hub import snapshot_download
from naholos.model import Tagger
from onnxruntime.quantization import QuantType, quantize_dynamic

out = sys.argv[1]
source = snapshot_download("Mikhailo/naholos-tagger", revision="23b7eb363987dafbb2506893aa9a40205ca8bee7",
                           allow_patterns=["*.json", "*.safetensors"])
model, _ = Tagger.load(source, "cpu")
ids = torch.randint(3, 250, (1, 70))
axes = {0: "batch", 1: "bytes"}
torch.onnx.export(model, (ids, torch.ones_like(ids)), "full.onnx", opset_version=17, dynamo=False,
                  input_names=["ids", "mask"], output_names=["scores"],
                  dynamic_axes={"ids": axes, "mask": axes, "scores": axes})
quantize_dynamic("full.onnx", out, weight_type=QuantType.QInt8, op_types_to_quantize=["MatMul"], per_channel=True)
os.remove("full.onnx")
