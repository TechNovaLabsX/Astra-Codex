package io.technovalabsx.astracodex;

import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * Pure HTTPS client supporting official OpenAI (Chat Completions & Responses),
 * Google Gemini (generateContent with x-goog-api-key header), and OpenAI-compatible endpoints.
 * Pure static builders/parsers are tested directly via JVM JUnit tests.
 */
public final class AiHttpClient {
    private static final int CONNECT_TIMEOUT_MS = 15000;
    private static final int READ_TIMEOUT_MS = 45000;
    private static final int MAX_RESPONSE_BYTES = 512 * 1024;

    private AiHttpClient() { }

    public static final class Response {
        public final boolean ok;
        public final int statusCode;
        public final String text;
        public final String error;
        public final String usage;

        Response(boolean ok, int statusCode, String text, String error, String usage) {
            this.ok = ok;
            this.statusCode = statusCode;
            this.text = text;
            this.error = error;
            this.usage = usage;
        }
    }

    public static String normalizeProvider(String provider) {
        if (provider == null) return "gemini";
        String p = provider.trim().toLowerCase(Locale.ROOT);
        if (p.equals("openai") || p.equals("gemini") || p.equals("compatible")) return p;
        return "compatible";
    }

    public static String validateEndpoint(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return "Endpoint URL is required.";
        String trimmed = rawUrl.trim();
        for (int i = 0; i < trimmed.length(); i++) {
            char c = trimmed.charAt(i);
            if (c <= 0x20 || c == 0x7f) return "Endpoint URL contains invalid whitespace or control characters.";
        }
        try {
            URI uri = URI.create(trimmed);
            if (!"https".equalsIgnoreCase(uri.getScheme())) {
                return "Only HTTPS endpoints are allowed for API security.";
            }
            if (uri.getHost() == null || uri.getHost().isEmpty()) {
                return "Endpoint URL must include a valid hostname.";
            }
            if (uri.getUserInfo() != null && !uri.getUserInfo().isEmpty()) {
                return "Endpoint URL must not contain embedded credentials.";
            }
            return null;
        } catch (IllegalArgumentException ex) {
            return "Invalid endpoint URL: " + ex.getMessage();
        }
    }

    public static String hostOf(String rawUrl) {
        try {
            URI uri = URI.create(rawUrl.trim());
            return uri.getHost() == null ? "" : uri.getHost();
        } catch (Exception ex) {
            return "";
        }
    }

    public static String buildTargetUrl(String provider, String endpoint, String model) throws IOException {
        String p = normalizeProvider(provider);
        String clean = endpoint.trim();
        while (clean.endsWith("/")) clean = clean.substring(0, clean.length() - 1);
        if ("gemini".equals(p)) {
            if (clean.contains(":generateContent")) return clean;
            String safeModel = URLEncoder.encode(model.trim().replaceFirst("^models/", ""), "UTF-8");
            if (clean.endsWith("/models")) return clean + "/" + safeModel + ":generateContent";
            return clean + "/models/" + safeModel + ":generateContent";
        }
        if (clean.endsWith("/chat/completions") || clean.endsWith("/responses")) return clean;
        if (clean.endsWith("/v1")) return clean + "/chat/completions";
        return clean + "/v1/chat/completions";
    }

    public static String buildRequestBody(String provider, String targetUrl, String model,
                                          String systemPrompt, String userPrompt, int maxTokens) throws Exception {
        return buildRequestBody(provider, targetUrl, model, systemPrompt, userPrompt, maxTokens, null);
    }

    public static String buildRequestBody(String provider, String targetUrl, String model,
                                          String systemPrompt, String userPrompt, int maxTokens,
                                          JSONArray imageAttachments) throws Exception {
        String p = normalizeProvider(provider);
        int boundedTokens = Math.max(64, Math.min(8192, maxTokens));
        boolean hasImgs = imageAttachments != null && imageAttachments.length() > 0;
        if ("gemini".equals(p)) {
            JSONObject body = new JSONObject();
            if (systemPrompt != null && !systemPrompt.trim().isEmpty()) {
                JSONObject sysPart = new JSONObject().put("text", systemPrompt);
                body.put("system_instruction", new JSONObject().put("parts", new JSONArray().put(sysPart)));
            }
            JSONArray parts = new JSONArray();
            parts.put(new JSONObject().put("text", userPrompt == null ? "" : userPrompt));
            if (hasImgs) {
                for (int i = 0; i < imageAttachments.length(); i++) {
                    JSONObject img = imageAttachments.optJSONObject(i);
                    if (img == null) continue;
                    String mime = img.optString("mime", "");
                    String data = img.optString("base64", "");
                    if (isAllowedImageMime(mime) && !data.isEmpty()) {
                        parts.put(new JSONObject().put("inline_data", new JSONObject()
                            .put("mime_type", mime)
                            .put("data", data)));
                    }
                }
            }
            JSONObject content = new JSONObject().put("role", "user").put("parts", parts);
            body.put("contents", new JSONArray().put(content));
            body.put("generationConfig", new JSONObject().put("maxOutputTokens", boundedTokens));
            return body.toString();
        }
        if (targetUrl != null && targetUrl.endsWith("/responses")) {
            JSONObject body = new JSONObject();
            body.put("model", model.trim());
            if (systemPrompt != null && !systemPrompt.trim().isEmpty()) {
                body.put("instructions", systemPrompt);
            }
            if (hasImgs) {
                JSONArray content = new JSONArray();
                content.put(new JSONObject().put("type", "input_text").put("text", userPrompt == null ? "" : userPrompt));
                for (int i = 0; i < imageAttachments.length(); i++) {
                    JSONObject img = imageAttachments.optJSONObject(i);
                    if (img == null) continue;
                    String mime = img.optString("mime", "");
                    String data = img.optString("base64", "");
                    if (isAllowedImageMime(mime) && !data.isEmpty()) {
                        content.put(new JSONObject()
                            .put("type", "input_image")
                            .put("image_url", "data:" + mime + ";base64," + data));
                    }
                }
                body.put("input", new JSONArray().put(new JSONObject().put("role", "user").put("content", content)));
            } else {
                body.put("input", userPrompt == null ? "" : userPrompt);
            }
            body.put("max_output_tokens", boundedTokens);
            return body.toString();
        }
        JSONArray messages = new JSONArray();
        if (systemPrompt != null && !systemPrompt.trim().isEmpty()) {
            messages.put(new JSONObject().put("role", "system").put("content", systemPrompt));
        }
        if (hasImgs) {
            JSONArray content = new JSONArray();
            content.put(new JSONObject().put("type", "text").put("text", userPrompt == null ? "" : userPrompt));
            for (int i = 0; i < imageAttachments.length(); i++) {
                JSONObject img = imageAttachments.optJSONObject(i);
                if (img == null) continue;
                String mime = img.optString("mime", "");
                String data = img.optString("base64", "");
                if (isAllowedImageMime(mime) && !data.isEmpty()) {
                    content.put(new JSONObject()
                        .put("type", "image_url")
                        .put("image_url", new JSONObject().put("url", "data:" + mime + ";base64," + data)));
                }
            }
            messages.put(new JSONObject().put("role", "user").put("content", content));
        } else {
            messages.put(new JSONObject().put("role", "user").put("content", userPrompt == null ? "" : userPrompt));
        }
        return new JSONObject()
            .put("model", model.trim())
            .put("messages", messages)
            .put("max_tokens", boundedTokens)
            .toString();
    }

    public static boolean isAllowedImageMime(String mime) {
        return "image/png".equals(mime) || "image/jpeg".equals(mime) || "image/webp".equals(mime);
    }

    public static String[] parseResponse(String provider, String rawJson) throws Exception {
        JSONObject root = new JSONObject(rawJson);
        String p = normalizeProvider(provider);
        String text = "";
        String usage = "";
        if ("gemini".equals(p)) {
            JSONArray cands = root.optJSONArray("candidates");
            if (cands != null && cands.length() > 0) {
                JSONObject c0 = cands.optJSONObject(0);
                JSONObject content = c0 == null ? null : c0.optJSONObject("content");
                JSONArray parts = content == null ? null : content.optJSONArray("parts");
                StringBuilder sb = new StringBuilder();
                if (parts != null) {
                    for (int i = 0; i < parts.length(); i++) {
                        JSONObject pt = parts.optJSONObject(i);
                        if (pt != null && pt.has("text")) {
                            if (sb.length() > 0) sb.append('\n');
                            sb.append(pt.optString("text", ""));
                        }
                    }
                }
                text = sb.toString();
            }
            JSONObject um = root.optJSONObject("usageMetadata");
            if (um != null) {
                int inT = um.optInt("promptTokenCount", 0);
                int outT = um.optInt("candidatesTokenCount", 0);
                if (inT > 0 || outT > 0) usage = inT + " in / " + outT + " out tok";
            }
            if (text.isEmpty() && root.has("promptFeedback")) {
                JSONObject fb = root.optJSONObject("promptFeedback");
                String reason = fb == null ? "" : fb.optString("blockReason", "");
                if (!reason.isEmpty()) throw new IOException("Blocked by provider safety filter: " + reason);
            }
            return new String[]{ text, usage };
        }
        // OpenAI Chat Completions format
        JSONArray choices = root.optJSONArray("choices");
        if (choices != null && choices.length() > 0) {
            JSONObject c0 = choices.optJSONObject(0);
            JSONObject msg = c0 == null ? null : c0.optJSONObject("message");
            if (msg != null) text = msg.optString("content", "");
        }
        // OpenAI Responses API format
        if (text.isEmpty() && root.has("output_text")) {
            text = root.optString("output_text", "");
        }
        if (text.isEmpty() && root.has("output")) {
            JSONArray outArr = root.optJSONArray("output");
            StringBuilder sb = new StringBuilder();
            if (outArr != null) {
                for (int i = 0; i < outArr.length(); i++) {
                    JSONObject item = outArr.optJSONObject(i);
                    JSONArray content = item == null ? null : item.optJSONArray("content");
                    if (content != null) {
                        for (int j = 0; j < content.length(); j++) {
                            JSONObject p0 = content.optJSONObject(j);
                            if (p0 != null && p0.has("text")) {
                                if (sb.length() > 0) sb.append('\n');
                                sb.append(p0.optString("text", ""));
                            }
                        }
                    }
                }
            }
            text = sb.toString();
        }
        JSONObject u = root.optJSONObject("usage");
        if (u != null) {
            int inT = u.optInt("prompt_tokens", u.optInt("input_tokens", 0));
            int outT = u.optInt("completion_tokens", u.optInt("output_tokens", 0));
            if (inT > 0 || outT > 0) usage = inT + " in / " + outT + " out tok";
        }
        return new String[]{ text, usage };
    }

    public static String sanitizeError(int status, String body, String apiKey) {
        String msg = "";
        if (body != null && !body.isEmpty()) {
            try {
                JSONObject o = new JSONObject(body);
                JSONObject err = o.optJSONObject("error");
                if (err != null) msg = err.optString("message", "");
                if (msg.isEmpty()) msg = o.optString("message", "");
            } catch (Exception ignored) { }
            if (msg.isEmpty()) msg = body.substring(0, Math.min(240, body.length()));
        }
        if (apiKey != null && !apiKey.isEmpty()) {
            msg = msg.replace(apiKey, "[REDACTED]");
        }
        if (msg.isEmpty()) msg = "HTTP " + status;
        else msg = "HTTP " + status + ": " + msg;
        return msg.replaceAll("[\\r\\n]+", " ").trim();
    }

    private static String readBounded(InputStream in) throws IOException {
        if (in == null) return "";
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int total = 0, n;
        while ((n = in.read(buf)) >= 0) {
            total += n;
            if (total > MAX_RESPONSE_BYTES) throw new IOException("Response exceeded 512 KiB limit.");
            out.write(buf, 0, n);
        }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    public static Response post(String provider, String endpoint, String model, String apiKey,
                                String systemPrompt, String userPrompt, int maxTokens) {
        return post(provider, endpoint, model, apiKey, systemPrompt, userPrompt, maxTokens, null);
    }

    public static Response post(String provider, String endpoint, String model, String apiKey,
                                String systemPrompt, String userPrompt, int maxTokens,
                                JSONArray imageAttachments) {
        String err = validateEndpoint(endpoint);
        if (err != null) return new Response(false, 0, "", err, "");
        if (model == null || model.trim().isEmpty()) return new Response(false, 0, "", "Model name is required.", "");
        if (apiKey == null || apiKey.trim().isEmpty()) return new Response(false, 0, "", "API key is not configured.", "");

        HttpURLConnection conn = null;
        try {
            String target = buildTargetUrl(provider, endpoint, model);
            String payload = buildRequestBody(provider, target, model, systemPrompt, userPrompt, maxTokens, imageAttachments);
            conn = (HttpURLConnection) new URL(target).openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setInstanceFollowRedirects(false);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            conn.setRequestProperty("Accept", "application/json");
            if ("gemini".equals(normalizeProvider(provider))) {
                conn.setRequestProperty("x-goog-api-key", apiKey.trim());
            } else {
                conn.setRequestProperty("Authorization", "Bearer " + apiKey.trim());
            }
            byte[] bytes = payload.getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
                os.flush();
            }
            int code = conn.getResponseCode();
            if (code >= 200 && code < 300) {
                String body = readBounded(conn.getInputStream());
                String[] parsed = parseResponse(provider, body);
                if (parsed[0].isEmpty()) {
                    return new Response(false, code, "", "Provider returned an empty text response.", parsed[1]);
                }
                return new Response(true, code, parsed[0], "", parsed[1]);
            }
            String errBody = readBounded(conn.getErrorStream());
            return new Response(false, code, "", sanitizeError(code, errBody, apiKey.trim()), "");
        } catch (Exception e) {
            String safe = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
            if (apiKey != null && !apiKey.isEmpty()) safe = safe.replace(apiKey.trim(), "[REDACTED]");
            return new Response(false, 0, "", "Connection error: " + safe, "");
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}
