# Runs scripts/repo-health/health.py for the two oxlint-turbo repos without editing the shared repos.txt.
import sys, pathlib
root = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(root / "scripts/repo-health"))
import health
health.REPOS = pathlib.Path(__file__).resolve().parents[1] / "repos.txt"
sys.argv = ["health.py", "--out", str(pathlib.Path(__file__).resolve().parents[1] / "results/repo-health.json")]
health.main()
