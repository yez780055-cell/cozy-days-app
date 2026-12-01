package com.littledays.app;

import java.io.IOException;
import java.net.URI;
import java.net.URL;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

final class GitHubWebReleases {
    static final int MAX_RESPONSE = 2 * 1024 * 1024;
    static final int PER_PAGE = 100;
    static final int MAX_PAGES = 5;
    private static final String REPOSITORY = "yez780055-cell/cozy-days-app";
    private static final String API = "https://api.github.com/repos/" + REPOSITORY + "/releases";
    private static final String ASSETS = "https://github.com/" + REPOSITORY + "/releases/download/";
    private static final Pattern ANY_SHELL_TAG = Pattern.compile("android-web-shell-([1-9][0-9]{0,9})-web-([1-9][0-9]{0,9})");

    interface Read { String get(URL url, int limit, boolean githubAsset, boolean optional) throws Exception; }

    static URL packageUrl(int shell, long web) throws Exception {
        if (shell < 1 || web < 2 || web > Integer.MAX_VALUE) throw new IOException("Invalid fallback identity");
        return new URL(ASSETS + "android-web-shell-" + shell + "-web-" + web + "/"
            + OnlineWebUpdates.packageName(shell, web));
    }

    private final int shell;
    private final boolean prerelease;
    private final Pattern tagPattern;

    GitHubWebReleases(int shell, boolean prerelease) {
        this.shell = shell;
        this.prerelease = prerelease;
        tagPattern = Pattern.compile("android-web-shell-" + shell + "-web-([1-9][0-9]{0,9})");
    }

    OnlineWebUpdates.Release check(int current, int failed, Read read) throws Exception {
        return checkWithStatus(current, failed, read).release;
    }

    OnlineWebUpdates.CheckResult checkWithStatus(int current, int failed, Read read) throws Exception {
        JSONObject selected = null;
        int newerShell = 0;
        boolean truncated = false;
        if (!prerelease) {
            String latest = read.get(new URL(API + "/latest"), MAX_RESPONSE, false, true);
            if (latest != null) {
                JSONObject release = new JSONObject(latest);
                newerShell = Math.max(newerShell, higherShell(release));
                if (revision(release) >= 2) selected = release;
            }
        }
        // A regular APK release, or a release for another shell, may be GitHub's latest.
        // Paginate with a bounded cap so >100 releases never silently misreport "up to date".
        if (selected == null) {
            int highest = 1;
            for (int page = 1; page <= MAX_PAGES; page++) {
                String query = page == 1 ? "?per_page=" + PER_PAGE : "?per_page=" + PER_PAGE + "&page=" + page;
                JSONArray releases = new JSONArray(read.get(new URL(API + query), MAX_RESPONSE, false, false));
                for (int i = 0; i < releases.length(); i++) {
                    JSONObject release = releases.getJSONObject(i);
                    newerShell = Math.max(newerShell, higherShell(release));
                    int web = revision(release);
                    if (web > highest) {
                        highest = web;
                        selected = release;
                    }
                }
                if (releases.length() < PER_PAGE) break;
                if (page == MAX_PAGES) truncated = true;
            }
        }
        if (selected == null) {
            return new OnlineWebUpdates.CheckResult(null, newerShell > shell, newerShell, truncated);
        }
        int web = revision(selected);
        if (web <= current || web == failed) {
            return new OnlineWebUpdates.CheckResult(null, newerShell > shell, newerShell, truncated);
        }

        String filename = OnlineWebUpdates.packageName(shell, web);
        String base = ASSETS + selected.getString("tag_name") + "/";
        JSONArray assets = selected.getJSONArray("assets");
        JSONObject manifest = asset(assets, base, "latest.json");
        long manifestBytes = OnlineWebUpdates.integer(manifest, "size");
        if (manifestBytes < 1 || manifestBytes > OnlineWebUpdates.MAX_CATALOG) {
            throw new IOException("Invalid GitHub manifest size");
        }
        JSONObject pkg = asset(assets, base, filename);
        URL packageUrl = new URL(base + filename);
        JSONObject json = new JSONObject(read.get(new URL(base + "latest.json"), OnlineWebUpdates.MAX_CATALOG, true, false));
        OnlineWebUpdates.Release release = OnlineWebUpdates.parseCatalog(json, shell, packageUrl, true);
        String digest = pkg.isNull("digest") ? "" : pkg.getString("digest");
        if (release.web != web || release.bytes != OnlineWebUpdates.integer(pkg, "size")
                || (!digest.isEmpty() && !digest.equals("sha256:" + release.sha256))) {
            throw new IOException("GitHub release assets do not match the manifest");
        }
        return new OnlineWebUpdates.CheckResult(release, newerShell > shell, newerShell, false);
    }

    private int higherShell(JSONObject release) {
        if (!Boolean.FALSE.equals(release.opt("draft")) || !Boolean.valueOf(prerelease).equals(release.opt("prerelease"))) return 0;
        var match = ANY_SHELL_TAG.matcher(release.optString("tag_name"));
        if (!match.matches()) return 0;
        long foundShell = Long.parseLong(match.group(1));
        return foundShell > shell && foundShell <= Integer.MAX_VALUE ? (int) foundShell : 0;
    }

    private int revision(JSONObject release) {
        // Require explicit boolean flags so an incomplete record cannot cross channels.
        if (!Boolean.FALSE.equals(release.opt("draft")) || !Boolean.valueOf(prerelease).equals(release.opt("prerelease"))) return 0;
        var match = tagPattern.matcher(release.optString("tag_name"));
        if (!match.matches()) return 0;
        long revision = Long.parseLong(match.group(1));
        return revision <= Integer.MAX_VALUE ? (int) revision : 0;
    }

    private static JSONObject asset(JSONArray assets, String base, String filename) throws Exception {
        for (int i = 0; i < assets.length(); i++) {
            JSONObject asset = assets.getJSONObject(i);
            if (filename.equals(asset.optString("name")) && "uploaded".equals(asset.optString("state"))
                    && (base + filename).equals(asset.optString("browser_download_url"))) return asset;
        }
        throw new IOException("Missing GitHub release asset: " + filename);
    }

    static URI assetRedirect(URI current, String location) throws IOException {
        try {
            URI target = current.resolve(location);
            String host = target.getHost();
            if ("https".equals(target.getScheme()) && target.getUserInfo() == null && target.getPort() == -1
                    && target.getRawFragment() == null
                    && ("release-assets.githubusercontent.com".equals(host) || "objects.githubusercontent.com".equals(host))) {
                return target;
            }
        } catch (IllegalArgumentException | NullPointerException ignored) {
            // Treat malformed redirects like any other invalid response.
        }
        throw new IOException("Invalid GitHub asset redirect");
    }
}
