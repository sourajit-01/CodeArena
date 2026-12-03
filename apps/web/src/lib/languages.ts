export const languages = {
  c: "C",
  cpp: "C++",
  java: "Java",
  python: "Python",
} as const;
export type Language = keyof typeof languages;

export function isLanguage(value: unknown): value is Language {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(languages, value)
  );
}

export const editorLanguage = (value: string) =>
  value === "c" ? "cpp" : value;

export const starters: Record<Language, string> = {
  c: "#include <stdio.h>\n\nint main(void) {\n    /* Read from stdin and write the answer. */\n    return 0;\n}\n",
  cpp: "#include <iostream>\n#include <string>\n\nint main() {\n    // Read from stdin and write the answer.\n    // Use std::string, std::cin, and std::cout.\n    return 0;\n}\n",
  java: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner input = new Scanner(System.in);\n        // Read the input and print your answer.\n    }\n}\n",
  python:
    "# Read from standard input and write the answer to standard output.\nimport sys\n\ndef solve(data):\n    pass\n\nif __name__ == '__main__':\n    solve(sys.stdin.read().split())\n",
};
