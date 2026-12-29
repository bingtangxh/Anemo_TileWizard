(function () {
    "use strict";
    importScripts("//Microsoft.WinJS.2.0/js/base.js");
    var instance = Windows.UI.WebUI.WebUIBackgroundTaskInstance.current;
    var settings = Windows.Storage.ApplicationData.current.localSettings.values;
    var work = null;
    var finished = false;
    var canceled = false;

    // Record the trigger immediately, so interrupted runs never look like an older success.
    settings["lastRun"] = new Date().toString();
    settings["lastBackgroundUpdateStatus"] = "Running";
    settings["lastBackgroundUpdateError"] = "";
    settings["lastBackgroundUpdateCompletedAt"] = "";

    function finish(status, error) {
        if (finished) { return; }
        finished = true;
        settings[instance.task.taskId.toString()] = status;
        settings["lastBackgroundUpdateStatus"] = status;
        settings["lastBackgroundUpdateError"] = error ? (error.message || String(error)) : "";
        settings["lastBackgroundUpdateCompletedAt"] = new Date().toString();
        close();
    }
    instance.addEventListener("canceled", function () {
        canceled = true;
        if (work) { work.cancel(); }
        finish("Canceled");
    });

    // Close only after all asynchronous work finishes.
    work = WinJS.Promise.as().then(function () {
        var step = settings["step"];
        settings["step"] = typeof step === "number" && step < 100 ? step + 1 : 1;
        updateBadge(new Date().getDay() === 4 ? "50" : "0");
        if (settings["autoUpdateWallpaperIntheBackground"] !== true) { return "Skipped"; }
        return getLatestWallpaper().then(function (image) {
            if (canceled) { return "Canceled"; }
            var errors = [];
            // Each switch acts independently, even if the other update fails.
            if (settings["isDescriptionCopyEnabledWhileSwitchingWallpaper"] === true) {
                try { updateDescriptionTile(image); }
                catch (error) { errors.push("Tile: " + (error.message || String(error))); }
            }
            var wallpaper = WinJS.Promise.as().then(function () {
                if (canceled || settings["isWallpaperSubmissionEnabled"] !== true) { return; }
                return downloadImage(image).then(function (file) {
                    if (canceled) { return; }
                    return Windows.System.UserProfile.LockScreen.setImageFileAsync(file);
                });
            });
            return wallpaper.then(null, function (error) {
                errors.push("LockScreen: " + (error.message || String(error)));
            }).then(function () {
                if (errors.length) { throw new Error(errors.join("; ")); }
                return "Succeeded";
            });
        });
    });
    work.then(function (status) { finish(status); }, function (error) {
        finish(canceled ? "Canceled" : "Failed", error);
    });

    function getLatestWallpaper() {
        var network = Windows.Networking.Connectivity;
        var profile = network.NetworkInformation.getInternetConnectionProfile();
        if (!profile || profile.getNetworkConnectivityLevel() !== network.NetworkConnectivityLevel.internetAccess) {
            throw new Error("No Internet connection");
        }
        // Match the foreground market, requesting only the latest day.
        var uri = new Windows.Foundation.Uri("https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=en-US&_ts=" + Date.now());
        return httpGet(uri, false).then(function (text) {
            var data = JSON.parse(text);
            if (!data.images || !data.images.length) { throw new Error("Bing returned no wallpaper data"); }
            return data.images[0];
        });
    }
    function httpGet(uri, binary) {
        var client = new Windows.Web.Http.HttpClient();
        var operation;
        try { operation = binary ? client.getBufferAsync(uri) : client.getStringAsync(uri); }
        catch (error) { client.close(); throw error; }
        // Timeout cancels the HTTP operation. Release native resources on either path.
        return WinJS.Promise.timeout(20000, operation).then(function (result) {
            client.close();
            return result;
        }, function (error) {
            client.close();
            throw error;
        });
    }
    function downloadImage(image) {
        if (typeof image.url !== "string" || !image.url) { throw new Error("Bing returned no wallpaper URL"); }
        var url = image.url.charAt(0) === "/" ? "https://www.bing.com" + image.url : image.url;
        return httpGet(new Windows.Foundation.Uri(url), true).then(function (buffer) {
            return Windows.Storage.ApplicationData.current.temporaryFolder.createFileAsync(
                "backgroundLockScreenImage.jpg", Windows.Storage.CreationCollisionOption.replaceExisting
            ).then(function (file) {
                return Windows.Storage.FileIO.writeBufferAsync(file, buffer).then(function () { return file; });
            });
        });
    }
    function updateBadge(value) {
        var notifications = Windows.UI.Notifications;
        var xml = notifications.BadgeUpdateManager.getTemplateContent(notifications.BadgeTemplateType.badgeNumber);
        xml.selectSingleNode("/badge").setAttribute("value", value);
        notifications.BadgeUpdateManager.createBadgeUpdaterForApplication().update(new notifications.BadgeNotification(xml));
    }
    function updateDescriptionTile(image) {
        var notifications = Windows.UI.Notifications;
        var templates = notifications.TileTemplateType;
        var template;
        // Radio values are strings. Missing/invalid styles use the UI default.
        switch (Number(settings["selectedStyle"])) {
            case 5: template = templates.tileWide310x150Text05; break;
            case 1: template = templates.tileWide310x150Text01; break;
            case 3: template = templates.tileWide310x150Text03; break;
            case 4: template = templates.tileWide310x150Text04; break;
            default: template = templates.tileWide310x150Text09; break;
        }
        var xml = notifications.TileUpdateManager.getTemplateContent(template);
        var nodes = xml.getElementsByTagName("text");
        var texts = [image.title || "", image.copyright || "",
            settings["currentTileText2"] || "", settings["currentTileText3"] || "", settings["currentTileText4"] || ""];
        for (var i = 0; i < nodes.length; i++) {
            nodes[i].appendChild(xml.createTextNode(texts[i] || ""));
        }
        notifications.TileUpdateManager.createTileUpdaterForApplication().update(new notifications.TileNotification(xml));
        settings["currentTileText0"] = texts[0];
        settings["currentTileText1"] = texts[1];
    }
})();
