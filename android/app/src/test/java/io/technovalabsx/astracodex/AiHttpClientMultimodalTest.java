package io.technovalabsx.astracodex;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class AiHttpClientMultimodalTest {
    @Test
    public void geminiRequestIncludesInlineImageData() throws Exception {
        JSONArray imgs = new JSONArray().put(new JSONObject()
            .put("mime", "image/png")
            .put("base64", "iVBORw0KGgo="));
        String body = AiHttpClient.buildRequestBody(
            "gemini",
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
            "gemini-2.5-flash",
            "You are helpful.",
            "Explain this screenshot.",
            512,
            imgs);
        JSONObject json = new JSONObject(body);
        JSONArray parts = json.getJSONArray("contents").getJSONObject(0).getJSONArray("parts");
        assertEquals(2, parts.length());
        assertEquals("image/png", parts.getJSONObject(1).getJSONObject("inline_data").getString("mime_type"));
        assertEquals("iVBORw0KGgo=", parts.getJSONObject(1).getJSONObject("inline_data").getString("data"));
    }

    @Test
    public void openaiChatRequestIncludesImageUrlDataUri() throws Exception {
        JSONArray imgs = new JSONArray().put(new JSONObject()
            .put("mime", "image/jpeg")
            .put("base64", "/9j/4AAQ="));
        String body = AiHttpClient.buildRequestBody(
            "openai",
            "https://api.openai.com/v1/chat/completions",
            "gpt-4o-mini",
            "Sys",
            "Describe.",
            512,
            imgs);
        JSONObject json = new JSONObject(body);
        JSONArray content = json.getJSONArray("messages").getJSONObject(1).getJSONArray("content");
        assertEquals("image_url", content.getJSONObject(1).getString("type"));
        assertTrue(content.getJSONObject(1).getJSONObject("image_url").getString("url").startsWith("data:image/jpeg;base64,"));
    }

    @Test
    public void disallowedImageMimeIsIgnored() throws Exception {
        JSONArray imgs = new JSONArray().put(new JSONObject()
            .put("mime", "image/svg+xml")
            .put("base64", "PHN2Zz4="));
        String body = AiHttpClient.buildRequestBody(
            "gemini",
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
            "gemini-2.5-flash",
            "",
            "Hello",
            256,
            imgs);
        JSONArray parts = new JSONObject(body).getJSONArray("contents").getJSONObject(0).getJSONArray("parts");
        assertEquals(1, parts.length());
    }
}
