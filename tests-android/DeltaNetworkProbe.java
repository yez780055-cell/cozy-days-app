package com.littledays.app;

import java.io.*;
import java.net.URL;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.Signature;
import java.security.cert.CertificateFactory;
import java.util.*;
import org.json.*;

public final class DeltaNetworkProbe {
    public static void main(String[] args) throws Exception {
        File root = new File("/data/local/tmp/cozy-delta-network-" + UUID.randomUUID());
        if (!root.mkdir()) throw new IOException("test root");
        var online = new OnlineWebUpdates();
        String base = BuildConfig.WEB_UPDATE_ROOT;
        var signer = CertificateFactory.getInstance("X.509").generateCertificate(new ByteArrayInputStream(
            online.files(new OnlineWebUpdates.Release(3, 135, "", new URL(base + "normal/package"), false))
                .metadata("signer.cer", 8192)));
        try {
            JSONObject routingCatalog = new JSONObject(OnlineWebUpdates.read(new URL(base + "normal/latest.json"), 8192, false, false));
            routingCatalog.put("objectLayout", "sha256-v1");
            var routed = OnlineWebUpdates.cloudRelease(routingCatalog, 3, new URI(base));
            DeltaUpdateProbe.require(routed.url.toString().equals("https://github.com/yez780055-cell/cozy-days-app/releases/download/android-web-shell-3-web-3/Cozy-Days-Web-3-3.cozyupdate")
                && routed.githubAsset && !routed.deltaGitHubAsset, "cloud catalog fixes the GitHub fallback and keeps cloud redirect rules separate");
            DeltaUpdateProbe.require(routed.objectBase.toString().equals(base + "objects/")
                && routed.metadataBase.toString().equals(base + "shell-3/web-3/"), "shared objects and version metadata are independent");
            routingCatalog.remove("objectLayout");
            DeltaUpdateProbe.require(OnlineWebUpdates.cloudRelease(routingCatalog, 3, new URI(base)).objectBase.toString()
                .equals(base + "shell-3/web-3/"), "legacy cloud object layout remains readable");
            routingCatalog.put("objectLayout", "https://untrusted.invalid/");
            boolean rejected = false;
            try { OnlineWebUpdates.cloudRelease(routingCatalog, 3, new URI(base)); } catch (IOException expected) { rejected = true; }
            DeltaUpdateProbe.require(rejected, "cloud metadata cannot inject arbitrary object URL");
            DeltaUpdateProbe.require(GitHubWebReleases.assetRedirect(new URI(routed.url.toString()),
                "https://release-assets.githubusercontent.com/fixture?token=synthetic").getHost().equals("release-assets.githubusercontent.com"),
                "GitHub CDN redirect remains supported");
            for (String location : List.of("http://release-assets.githubusercontent.com/x", "https://github.com.attacker.invalid/x",
                    "https://user:password@objects.githubusercontent.com/x", "https://objects.githubusercontent.com:443/x")) {
                boolean unsafe = false;
                try { GitHubWebReleases.assetRedirect(new URI(routed.url.toString()), location); } catch (IOException expected) { unsafe = true; }
                DeltaUpdateProbe.require(unsafe, "unsafe GitHub redirect rejected");
            }
            for (String mode : List.of("normal", "missing", "signature", "hash", "cut", "fullfail",
                    "cloud-normal", "cloud-missing", "cloud-signature", "cloud-hash", "cloud-cut", "cloud-fullfail", "cloud-redirect", "cloud-fullhash")) {
                boolean cloud = mode.startsWith("cloud-");
                String scenario = cloud ? mode.substring(6) : mode;
                boolean bothFail = scenario.equals("fullfail") || scenario.equals("fullhash");
                File testRoot = new File(root, mode); testRoot.mkdir();
                var context = new DeltaUpdateProbe.TestContext(testRoot);
                WebBundles bundles = new WebBundles(context, () -> {
                    Signature verifier = Signature.getInstance("SHA256withRSA"); verifier.initVerify(signer); return verifier;
                });
                File local = new File(testRoot, "cozy-web-bundles/3-2"); local.mkdirs();
                new File(local, "assets").mkdir();
                java.nio.file.Files.write(new File(local, "index.html").toPath(), "<html>offline fixture</html>".getBytes(StandardCharsets.UTF_8));
                java.nio.file.Files.write(new File(local, "assets/font.woff2").toPath(), "unchanged font".getBytes(StandardCharsets.UTF_8));
                java.nio.file.Files.write(new File(local, "assets/app.js").toPath(), "first revision".getBytes(StandardCharsets.UTF_8));
                // Historical version without a local manifest exercises the inventory migration.
                context.state.put("shell", 3); context.state.put("web", 2);
                JSONObject catalog = new JSONObject(OnlineWebUpdates.read(new URL(base + mode + "/latest.json"), 8192, false, false));
                var release = OnlineWebUpdates.parseCatalog(catalog, 3, new URL(base + mode + "/Cozy-Days-Web-3-3.cozyupdate"), false);
                if (cloud) release = new OnlineWebUpdates.Release(release.web, release.bytes, release.sha256,
                    new URL(base + mode + "/github/Cozy-Days-Web-3-3.cozyupdate"), true,
                    new URL(base + mode + "/metadata/"), new URL(base + mode + "/objects/"), false);
                final var selectedRelease = release;
                int[] full = {0};
                File prepared = null;
                try {
                    prepared = DeltaWebUpdates.prepareOrFull(
                        () -> bundles.prepareDelta(selectedRelease, online.files(selectedRelease), (n, total) -> {}, () -> {}),
                        bundles::discardStaged, () -> {
                            full[0]++;
                            File download = new File(testRoot, "download.cozyupdate");
                            try {
                                online.download(selectedRelease, download, (n, total) -> {}, () -> {});
                                try (InputStream input = new FileInputStream(download)) { return bundles.prepareFull(input, selectedRelease.web, () -> {}); }
                            } finally { download.delete(); }
                        });
                } catch (Exception error) {
                    if (!bothFail) throw error;
                } finally { if (bothFail) bundles.discardStaged(); }
                DeltaUpdateProbe.require(bundles.activeRevision() == 2 && local.isDirectory(), mode + " preserves stable until activation");
                DeltaUpdateProbe.require(full[0] == (scenario.equals("normal") ? 0 : 1), mode + " full fallback count");
                if (bothFail) {
                    DeltaUpdateProbe.require(prepared == null && !new File(testRoot, "cozy-web-bundles/staging").exists(), "both network failures leave no staging");
                } else {
                    bundles.activate(prepared, 3); bundles.beginTrial(); bundles.confirmStartup();
                    DeltaUpdateProbe.require(bundles.activeRevision() == 3 && bundles.onStartup().isDirectory(), mode + " installed directory cold-starts offline");
                }
            }
            System.out.println("PASS HTTPS delta transport, legacy inventory, signed full fallback and double-failure preservation");
        } finally { DeltaUpdateProbe.remove(root); }
    }
}
