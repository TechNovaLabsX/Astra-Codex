package io.technovalabsx.astracodex;

import java.util.Locale;

/**
 * Pure Java validation helpers for SAF bridge inputs, asset paths, and filenames.
 * Tested directly via JVM JUnit tests.
 */
public final class PathValidator {
    public static final int MAX_TEXT_BYTES = 256 * 1024;
    public static final int MAX_EXPORT_BYTES = 4 * 1024 * 1024;

    private PathValidator() { }

    public static boolean isSafeReqId(String id) {
        return id != null && id.matches("[A-Za-z0-9._-]{1,80}");
    }

    public static String sanitizeFileName(String name) {
        if (name == null) return "Untitled.txt";
        String trimmed = name.substring(0, Math.min(120, name.length()))
            .replaceAll("[\\\\/\\u0000-\\u001f:*?\"<>|]", "_").trim();
        if (trimmed.isEmpty() || trimmed.equals(".") || trimmed.equals("..")) {
            return "Untitled.txt";
        }
        return trimmed;
    }

    public static boolean isSafeRelativePath(String path) {
        if (path == null || path.isEmpty() || path.startsWith("/") || path.startsWith("\\")) {
            return false;
        }
        if (path.indexOf('\0') >= 0 || path.contains("\\")) return false;
        String[] parts = path.split("/");
        for (String p : parts) {
            if (p.isEmpty() || p.equals(".") || p.equals("..")) return false;
        }
        return true;
    }

    public static boolean isAllowedAssetPath(String path) {
        if (path == null || !path.startsWith("/") || path.contains("..") || path.contains("\\")) {
            return false;
        }
        return !path.contains("\0");
    }

    public static boolean isContentScheme(String uriString) {
        if (uriString == null) return false;
        return uriString.toLowerCase(Locale.ROOT).startsWith("content://");
    }

    public static String mimeForFileName(String name) {
        String low = (name == null ? "" : name).toLowerCase(Locale.ROOT);
        if (low.endsWith(".zip")) return "application/zip";
        if (low.endsWith(".json")) return "application/json";
        if (low.endsWith(".html") || low.endsWith(".htm")) return "text/html";
        if (low.endsWith(".css")) return "text/css";
        if (low.endsWith(".csv")) return "text/csv";
        if (low.endsWith(".svg")) return "image/svg+xml";
        if (low.endsWith(".sql")) return "application/sql";
        if (low.endsWith(".py")) return "text/x-python";
        if (low.endsWith(".js") || low.endsWith(".mjs")) return "application/javascript";
        if (low.endsWith(".ts") || low.endsWith(".tsx")) return "text/plain";
        return "text/plain";
    }
}
