# MESSINHO checkpoint management

The checkpoint manager writes project-owned model/optimizer/scheduler state atomically and emits a JSON sidecar manifest with SHA-256, byte size, step, timestamp, model configuration, and tokenizer hash.

## API

- `save_checkpoint(..., overwrite=False)`: creates a new checkpoint and sidecar without clobbering either existing path. Existing regular files, symlinks and dangling symlinks are treated as occupied targets. Installation uses same-directory temporary files and create-only hard links.
- `save_checkpoint(..., overwrite=True)`: explicitly replaces an existing checkpoint pair. This is intended for controlled in-place training progress updates, not for publishing a new model release. The training-state adapter opts in explicitly when it writes successive steps to the same run path.
- `verify_checkpoint(path)`: verifies file presence, rejects symlinks/non-regular files, checks SHA-256, size, exact manifest schema, timestamp and tokenizer metadata before deserialization.
- `load_checkpoint(...)`: verifies integrity and model configuration, then restores model, optional optimizer/scheduler and CPU RNG state using PyTorch's restricted `weights_only=True` loader.

Run tests from this directory:

~~~bash
PYTHONPATH=../architecture python -m unittest -v test_messinho_checkpoints.py
~~~

## Security and retention

The PyTorch serialization container is pickle-based, but loading uses the restricted weights-only unpickler rather than unrestricted object deserialization. This reduces the risk of arbitrary custom-object construction; it does not prove the provenance or trustworthiness of a publisher, and it is not a substitute for source review. Keep checkpoint files and their sidecars together. This module never downloads checkpoints and never deletes older checkpoints automatically. Retention and backup policy require a separately agreed operational policy.
