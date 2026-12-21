**@mindbutter/encoder-onnx** encodes text as vectors for search by meaning, with the mdbr-leaf-ir
int8 model on onnxruntime-node. It is the only package that imports the model runtime. The design is
in [Search](../../docs/design/first-build/search.md).

```ts
import { resolveModelDir, startONNXEncoder } from '@mindbutter/encoder-onnx';

const started = await startONNXEncoder(resolveModelDir(process.env) ?? '');

if (started.kind === 'started') {
  const [vector] = await started.encoder.encode(['which foods make Ana ill'], 'query');
}
```

- `bun run models` at the repo root downloads the model and tokenizer files into the model folder
  and checks each against its pinned SHA-256. The folder is `$MINDBUTTER_MODEL_DIR`, or
  `mindbutter/models/mdbr-leaf-ir` under `$XDG_DATA_HOME` (default `~/.local/share`).
  `resolveModelDir` returns `null` only when none of those variables and no `$HOME` is set.
- `startONNXEncoder` checks the same checksums before it loads the model. For a missing or damaged
  file, it returns `unavailable` with the reason and never throws.
- To load the runtime library from a folder, call `loadONNXRuntime` before the encoder starts. A
  compiled binary needs it because it unpacks the binding to a temp folder, where the binding can't
  find the library.
- Each text runs through the model alone, because the int8 graph quantizes a batch by its largest
  values.
- `splitText` splits a text of more than 510 tokens into chunks of at most 100 tokens, at
  paragraphs, then sentences, then words.
- The tests run the shared `Encoder` contract against the real model only when its files are in the
  model folder.
