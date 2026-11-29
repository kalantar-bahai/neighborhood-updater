# web

The Nucleus Assistant app. See the [repository README](../README.md) for the overview and [CONTRIBUTING.md](../CONTRIBUTING.md) for setup and checks.

## Local dev with cluster-notebook

All of the app's data (nuclei, locations, activities, people, roles and permissions) comes from `cluster-notebook`, a separate service. Run it alongside this app:

`cluster-notebook` must be checked out as a sibling of this repository (i.e. `neighborhood/` and `cluster-notebook/` share a parent directory). From inside your `cluster-notebook` checkout, run:

```bash
.venv/bin/uvicorn cluster_notebook.app:app --reload
```

It listens on `http://localhost:8000` by default, which is also the app's default `CLUSTER_NOTEBOOK_URL`. If `.env.local` sets `CLUSTER_NOTEBOOK_URL` to a different port, start uvicorn with a matching `--port` (e.g. `--port 8123`). A mismatch shows up as "fetch failed" in the app and `ECONNREFUSED` in the dev-server log. Requires a local Postgres instance per `cluster-notebook`'s own README/`.env`.
