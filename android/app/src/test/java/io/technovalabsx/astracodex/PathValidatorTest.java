package io.technovalabsx.astracodex;

import org.junit.Test;
import static org.junit.Assert.*;

public class PathValidatorTest {
    @Test public void testReqIdValidation() {
        assertTrue(PathValidator.isSafeReqId("req-123_abc.1"));
        assertFalse(PathValidator.isSafeReqId(null));
        assertFalse(PathValidator.isSafeReqId(""));
        assertFalse(PathValidator.isSafeReqId("bad;alert(1)"));
        assertFalse(PathValidator.isSafeReqId("../evil"));
    }

    @Test public void testSanitizeFileName() {
        assertEquals("main.py", PathValidator.sanitizeFileName("main.py"));
        assertEquals("தமிழ் கோப்பு.txt", PathValidator.sanitizeFileName("தமிழ் கோப்பு.txt"));
        assertEquals("Untitled.txt", PathValidator.sanitizeFileName(".."));
        assertEquals("Untitled.txt", PathValidator.sanitizeFileName("   "));
        assertEquals("a_b_c.txt", PathValidator.sanitizeFileName("a/b\\c.txt"));
    }

    @Test public void testTraversalRejected() {
        assertTrue(PathValidator.isSafeRelativePath("src/main.py"));
        assertTrue(PathValidator.isSafeRelativePath("README.md"));
        assertFalse(PathValidator.isSafeRelativePath("../secret"));
        assertFalse(PathValidator.isSafeRelativePath("src/../secret"));
        assertFalse(PathValidator.isSafeRelativePath("/etc/passwd"));
        assertFalse(PathValidator.isSafeRelativePath("src\\evil.py"));
        assertFalse(PathValidator.isSafeRelativePath("a//b.py"));
    }

    @Test public void testAssetPathAndScheme() {
        assertTrue(PathValidator.isAllowedAssetPath("/runtimes/micropython.wasm"));
        assertFalse(PathValidator.isAllowedAssetPath("/../AndroidManifest.xml"));
        assertFalse(PathValidator.isAllowedAssetPath("relative/path"));
        assertTrue(PathValidator.isContentScheme("content://com.android.externalstorage.documents/tree/primary%3AWork"));
        assertFalse(PathValidator.isContentScheme("file:///data/data/secret"));
        assertFalse(PathValidator.isContentScheme("javascript:alert(1)"));
    }

    @Test public void testMimeMapping() {
        assertEquals("application/zip", PathValidator.mimeForFileName("AstraCodeX.zip"));
        assertEquals("application/json", PathValidator.mimeForFileName("data.json"));
        assertEquals("text/csv", PathValidator.mimeForFileName("table.csv"));
        assertEquals("text/plain", PathValidator.mimeForFileName("notes.txt"));
    }
}
