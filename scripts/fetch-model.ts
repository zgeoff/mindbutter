import { resolveModelDir, writeModelFiles } from '../adapters/encoder-onnx/src/index.ts';

const modelDir = resolveModelDir(process.env);

if (modelDir === null) {
  process.stderr.write('Set MINDBUTTER_MODEL_DIR, XDG_DATA_HOME or HOME to name a folder.\n');
  process.exit(2);
}

try {
  const written = await writeModelFiles(modelDir);

  process.stdout.write(`Checked ${String(written.length)} model files in ${modelDir}.\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
