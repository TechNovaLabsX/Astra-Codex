package io.technovalabsx.astracodex;

import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

public final class AiHttpClientTest {
    @Test public void testValidateEndpointEnforcesHttps() {
        assertNull(AiHttpClient.validateEndpoint("https://api.openai.com/v1/chat/completions"));
        assertNull(AiHttpClient.validateEndpoint("https://generativelanguage.googleapis.com/v1beta"));
        assertNotNull(AiHttpClient.validateEndpoint("http://api.openai.com/v1/chat/completions"));
        assertNotNull(AiHttpClient.validateEndpoint("https://user:pass@api.openai.com/v1"));
        assertNotNull(AiHttpClient.validateEndpoint("https://bad host/v1"));
        assertNotNull(AiHttpClient.validateEndpoint(""));
    }

    @Test public void testBuildTargetUrl() throws Exception {
        assertEquals(
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
            AiHttpClient.buildTargetUrl("gemini", "https://generativelanguage.googleapis.com/v1beta/", "gemini-2.5-flash")
        );
        assertEquals(
            "https://api.openai.com/v1/chat/completions",
            AiHttpClient.buildTargetUrl("openai", "https://api.openai.com/v1", "gpt-6.2-sol")
        );
        assertEquals(
            "https://api.openai.com/v1/responses",
            AiHttpClient.buildTargetUrl("openai", "https://api.openai.com/v1/responses", "gpt-6.2-sol")
        );
        assertEquals(
            "https://openrouter.ai/api/v1/chat/completions",
            AiHttpClient.buildTargetUrl("compatible", "https://openrouter.ai/api/v1/chat/completions", "model-x")
        );
    }

    @Test public void testRequestBodyAndResponseParsing() throws Exception {
        String gBody = AiHttpClient.buildRequestBody(
            "gemini", "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
            "gemini-2.5-flash", "Be concise", "Explain sum()", 512);
        assertTrue(gBody.contains("system_instruction"));
        assertTrue(gBody.contains("Explain sum()"));

        String[] gParsed = AiHttpClient.parseResponse("gemini",
            "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"Adds items.\"}]}}],\"usageMetadata\":{\"promptTokenCount\":12,\"candidatesTokenCount\":5}}");
        assertEquals("Adds items.", gParsed[0]);
        assertEquals("12 in / 5 out tok", gParsed[1]);

        String oBody = AiHttpClient.buildRequestBody(
            "openai", "https://api.openai.com/v1/chat/completions",
            "gpt-6.2-sol", "Sys", "Hi", 256);
        assertTrue(oBody.contains("\"messages\""));
        String[] oParsed = AiHttpClient.parseResponse("openai",
            "{\"choices\":[{\"message\":{\"content\":\"Hello dev!\"}}],\"usage\":{\"prompt_tokens\":8,\"completion_tokens\":3}}");
        assertEquals("Hello dev!", oParsed[0]);
        assertEquals("8 in / 3 out tok", oParsed[1]);

        String rParsed[] = AiHttpClient.parseResponse("openai",
            "{\"output\":[{\"content\":[{\"type\":\"output_text\",\"text\":\"From responses\"}]}]}");
        assertEquals("From responses", rParsed[0]);
    }

    @Test public void testSanitizeErrorRedactsApiKey() {
        String msg = AiHttpClient.sanitizeError(401, "{\"error\":{\"message\":\"Bad key sk-secret-12345\"}}", "sk-secret-12345");
        assertTrue(msg.contains("HTTP 401"));
        assertTrue(msg.contains("[REDACTED]"));
        assertTrue(!msg.contains("sk-secret-12345"));
    }

    @Test public void testAiVaultKeyHint() {
        assertEquals("••••6789", AiVault.makeHint("sk-123456789"));
        assertEquals("••••ab", AiVault.makeHint("ab"));
        assertEquals("", AiVault.makeHint(""));
    }
}
