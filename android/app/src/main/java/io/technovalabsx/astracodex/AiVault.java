package io.technovalabsx.astracodex;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.JSONException;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Encrypts user-supplied AI API keys using Android Keystore (AES-256-GCM).
 * Plaintext keys are never returned to WebView JavaScript, logged, or backed up.
 */
final class AiVault {
    private static final String ANDROID_KEYSTORE = "AndroidKeyStore";
    private static final String KEY_ALIAS = "astra_codex_ai_key_v1";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int GCM_TAG_BITS = 128;

    private static final String PREFS = "astra_ai_prefs";
    private static final String P_PROVIDER = "provider";
    private static final String P_ENDPOINT = "endpoint";
    private static final String P_MODEL = "model";
    private static final String P_KEY_ENC = "api_key_enc";
    private static final String P_KEY_HINT = "api_key_hint";
    private static final String P_CONNECTED = "connected";

    private final SharedPreferences prefs;

    AiVault(Context context) {
        this.prefs = context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private SecretKey getOrCreateKey() throws Exception {
        KeyStore ks = KeyStore.getInstance(ANDROID_KEYSTORE);
        ks.load(null);
        KeyStore.Entry entry = ks.getEntry(KEY_ALIAS, null);
        if (entry instanceof KeyStore.SecretKeyEntry) {
            return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
        }
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE);
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build();
        kg.init(spec);
        return kg.generateKey();
    }

    private String encrypt(String plaintext) throws Exception {
        Cipher cipher = Cipher.getInstance(TRANSFORMATION);
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey());
        byte[] iv = cipher.getIV();
        byte[] ct = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
        return Base64.encodeToString(iv, Base64.NO_WRAP)
            + ":" + Base64.encodeToString(ct, Base64.NO_WRAP);
    }

    private String decrypt(String blob) throws Exception {
        if (blob == null || !blob.contains(":")) return null;
        String[] parts = blob.split(":", 2);
        byte[] iv = Base64.decode(parts[0], Base64.NO_WRAP);
        byte[] ct = Base64.decode(parts[1], Base64.NO_WRAP);
        Cipher cipher = Cipher.getInstance(TRANSFORMATION);
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), new GCMParameterSpec(GCM_TAG_BITS, iv));
        byte[] plain = cipher.doFinal(ct);
        return new String(plain, StandardCharsets.UTF_8);
    }

    static String makeHint(String apiKey) {
        if (apiKey == null || apiKey.isEmpty()) return "";
        String tail = apiKey.length() > 4 ? apiKey.substring(apiKey.length() - 4) : apiKey;
        return "••••" + tail;
    }

    synchronized void save(String provider, String endpoint, String model, String apiKeyOrEmpty) throws Exception {
        SharedPreferences.Editor ed = prefs.edit();
        ed.putString(P_PROVIDER, provider);
        ed.putString(P_ENDPOINT, endpoint);
        ed.putString(P_MODEL, model);
        boolean keyChanged = false;
        if (apiKeyOrEmpty != null && !apiKeyOrEmpty.trim().isEmpty()) {
            String trimmed = apiKeyOrEmpty.trim();
            ed.putString(P_KEY_ENC, encrypt(trimmed));
            ed.putString(P_KEY_HINT, makeHint(trimmed));
            keyChanged = true;
        }
        if (keyChanged) ed.putBoolean(P_CONNECTED, false);
        ed.apply();
    }

    synchronized void setConnected(boolean connected) {
        prefs.edit().putBoolean(P_CONNECTED, connected).apply();
    }

    synchronized void clear() {
        prefs.edit().clear().apply();
        try {
            KeyStore ks = KeyStore.getInstance(ANDROID_KEYSTORE);
            ks.load(null);
            if (ks.containsAlias(KEY_ALIAS)) ks.deleteEntry(KEY_ALIAS);
        } catch (Exception ignored) { }
    }

    synchronized String getProvider() {
        return prefs.getString(P_PROVIDER, "gemini");
    }

    synchronized String getEndpoint() {
        return prefs.getString(P_ENDPOINT, "https://generativelanguage.googleapis.com/v1beta");
    }

    synchronized String getModel() {
        return prefs.getString(P_MODEL, "gemini-2.5-flash");
    }

    synchronized boolean hasKey() {
        String enc = prefs.getString(P_KEY_ENC, null);
        return enc != null && !enc.isEmpty();
    }

    synchronized String readApiKey() throws Exception {
        String enc = prefs.getString(P_KEY_ENC, null);
        if (enc == null || enc.isEmpty()) return null;
        return decrypt(enc);
    }

    synchronized JSONObject toSafeJson() {
        JSONObject o = new JSONObject();
        try {
            boolean has = hasKey();
            o.put("ok", true);
            o.put("nativeVault", true);
            o.put("provider", getProvider());
            o.put("endpoint", getEndpoint());
            o.put("model", getModel());
            o.put("hasKey", has);
            o.put("keyHint", has ? prefs.getString(P_KEY_HINT, "••••") : "");
            o.put("connected", has && prefs.getBoolean(P_CONNECTED, false));
        } catch (JSONException ignored) { }
        return o;
    }
}
