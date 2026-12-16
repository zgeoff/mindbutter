export interface ModelFile {
  // The path in the model folder.
  readonly path: string;
  readonly url: string;
  readonly sha256: string;
}

// The files of the model, at a fixed Hugging Face revision of MongoDB/mdbr-leaf-ir, each with its
// SHA-256. An update changes the revision and every checksum together, after checking each large
// file against the SHA-256 that Hugging Face lists for it.
export const MODEL_FILES: readonly ModelFile[] = [
  buildModelFile(
    'onnx/model_quantized.onnx',
    '8c08cb4ecc00bad721b117a85738c537ceb9b85b3eedc52d9c6906fddaa55718',
  ),
  buildModelFile(
    'onnx/model_quantized.onnx_data',
    'e77ea96a124230e23e5bac8e26c3ffe5410154973d8635673fa0220b06c13f8b',
  ),
  buildModelFile(
    'tokenizer.json',
    'da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0',
  ),
  buildModelFile(
    'tokenizer_config.json',
    '46ac231e9b955a8af80fc7f23a0ecc65b524f1df84a02c2c82cbca354fb207b4',
  ),
];

const REVISION = '4262131b32c3182bd06e67e92ae69d7bd66e0c5c';

function buildModelFile(path: string, sha256: string): ModelFile {
  return {
    path,
    url: `https://huggingface.co/MongoDB/mdbr-leaf-ir/resolve/${REVISION}/${path}`,
    sha256,
  };
}
