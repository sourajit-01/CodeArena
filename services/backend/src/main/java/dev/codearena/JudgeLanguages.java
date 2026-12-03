package dev.codearena;

final class JudgeLanguages {
    static final String ALLOWED = "c|cpp|java|python";

    private JudgeLanguages() {}

    static boolean supported(String language) {
        return language != null && language.matches(ALLOWED);
    }
}
