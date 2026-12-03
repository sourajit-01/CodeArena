"""Build and verify the original CodeArena problem catalog."""
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "apps/web/src/lib/catalog.json"
PRIVATE = ROOT / "services/backend/src/main/resources/problems.json"
SOURCES = [ROOT / "content" / name for name in
           ("problems.tsv", "interview-patterns.tsv", "interview-patterns-advanced.tsv")]

def main():
    private = []
    public = []
    for row in (line for source in SOURCES for line in source.read_text(encoding="utf-8").splitlines()):
        if not row or row.startswith("#"):
            continue
        slug, title, difficulty, tags, statement, input_format, output_format, constraints, hint, editorial, cases, algorithm = row.split("|", 11)
        examples = []
        solution = "import math\nimport collections\nimport bisect\nimport heapq\nimport sys\n\ndef solve(data):\n"
        solution += "\n".join("    " + line for line in algorithm.split(r"\n"))
        reference = {}
        exec(compile(solution, f"<trusted catalog reference: {slug}>", "exec"), reference)
        for pair in cases.split("~"):
            given, expected = pair.split("=>")
            result = str(reference["solve"](given.split()))
            if result != expected:
                raise ValueError(f"{slug}: {given!r} produced {result!r}; expected {expected!r}")
            examples.append({"input": given, "output": expected})
        if len(examples) != 3 or len({case["input"] for case in examples}) != 3:
            raise ValueError(f"{slug} needs three distinct fixtures")
        item = dict(id=len(public) + 1, slug=slug, title=title, difficulty=difficulty, tags=tags.split(","),
                    summary=statement.split(". ")[0].removesuffix(".") + ".", statement=statement,
                    inputFormat=input_format, outputFormat=output_format, constraints=constraints,
                    hints=[hint, editorial], editorial=editorial, examples=examples[:1])
        public.append(item)
        private.append(dict(item, tests=examples, reference=solution + "\n\nprint(solve(sys.stdin.read().split()))\n"))
    if len(public) != 100 or len({item["slug"] for item in public}) != len(public):
        raise ValueError("Expected exactly 100 unique original problems")
    for target, value in ((PUBLIC, public), (PRIVATE, private)):
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Verified {sum(len(item['tests']) for item in private)} cases for {len(public)} problems.")

if __name__ == "__main__":
    main()
