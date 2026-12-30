package io.technovalabsx.astracodex;

import org.junit.Test;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.nio.charset.StandardCharsets;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

/**
 * Regression guard preventing Android 11-16 (API 30-36) startup NPE caused by
 * calling PhoneWindow.getInsetsController() before setContentView() / getDecorView(),
 * and ensuring API 33+ OnBackInvokedCallback is isolated from MainActivity fields.
 */
public final class MainActivityStartupOrderTest {
    private String readMainActivity() throws Exception {
        File f = new File("src/main/java/io/technovalabsx/astracodex/MainActivity.java");
        if (!f.exists()) {
            f = new File("app/src/main/java/io/technovalabsx/astracodex/MainActivity.java");
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (FileInputStream in = new FileInputStream(f)) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) >= 0) out.write(buf, 0, n);
        }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    @Test public void testApplySystemBarsRunsAfterSetContentView() throws Exception {
        String src = readMainActivity();
        int onCreateStart = src.indexOf("public void onCreate(");
        assertTrue("onCreate must exist", onCreateStart >= 0);
        int onCreateEnd = src.indexOf("private void applySystemBars()", onCreateStart);
        String onCreateBody = src.substring(onCreateStart, onCreateEnd);

        int setContentIdx = onCreateBody.indexOf("setContentView(root);");
        int applyBarsIdx = onCreateBody.indexOf("applySystemBars();");
        assertTrue("setContentView(root) must exist in onCreate", setContentIdx >= 0);
        assertTrue("applySystemBars() must exist in onCreate", applyBarsIdx >= 0);
        assertTrue("applySystemBars() must be called AFTER setContentView(root) to prevent API 30-36 PhoneWindow NPE",
            applyBarsIdx > setContentIdx);
    }

    @Test public void testDecorViewInitializedBeforeInsetsController() throws Exception {
        String src = readMainActivity();
        int start = src.indexOf("private void applySystemBars()");
        int end = src.indexOf("private void handleBackNavigation()", start);
        String body = src.substring(start, end);

        int decorIdx = body.indexOf("w.getDecorView()");
        int ctrlIdx = body.indexOf("w.getInsetsController()");
        assertTrue("w.getDecorView() must exist in applySystemBars", decorIdx >= 0);
        assertTrue("w.getInsetsController() must exist in applySystemBars", ctrlIdx >= 0);
        assertTrue("w.getDecorView() must run BEFORE w.getInsetsController()", decorIdx < ctrlIdx);
    }

    @Test public void testOnBackInvokedCallbackNotDirectField() throws Exception {
        String src = readMainActivity();
        assertFalse("MainActivity must not declare OnBackInvokedCallback directly as a field",
            src.contains("private OnBackInvokedCallback backCallback;"));
        assertTrue("Api33Back helper must exist", src.contains("private static final class Api33Back"));
    }
}
