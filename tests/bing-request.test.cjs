const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync('Anemo_TileWizard/Anemo_TileWizard.Shared/js/default.js', 'utf8');
function load(xhr) {
    const context = {
        console: { error() {} },
        WinJS: { Application: { start() {} }, xhr, Promise: { timeout: (ms, operation) => operation } },
        Windows: {
            ApplicationModel: { Background: {}, Activation: {} },
            Storage: { ApplicationData: { current: { localSettings: { values: {} } } } },
            Networking: { Connectivity: {
                NetworkConnectivityLevel: { internetAccess: 3 },
                NetworkInformation: { getInternetConnectionProfile: () => ({ getNetworkConnectivityLevel: () => 3 }) }
            } }
        }
    };
    vm.createContext(context);
    vm.runInContext(source, context);
    return context;
}

test('HTTP rejection shows status, headers and response rather than XHR object type', () => {
    const context = load();
    const result = context.formatBingRequestError({
        status: 403, statusText: 'Forbidden', readyState: 4,
        responseText: '<html>Access denied</html>',
        getAllResponseHeaders: () => 'content-type: text/html'
    }, 'https://www.bing.com/test');
    for (const text of ['403 Forbidden']) {
        assert.ok(result.includes(text));
    }
    assert.ok(!result.includes('[object XMLHttpRequest]'));
});

function nativeHttp(context, options = {}) {
    const events = [];
    context.displayShape = text => events.push(text);
    context.Windows.Foundation = { Uri: function (url) { this.url = url; } };
    context.Windows.Web = { Http: { HttpClient: function () {
        this.defaultRequestHeaders = { tryAppendWithoutValidation(name, value) { events.push([name, value]); } };
        this.close = () => events.push('client-close');
        this.getAsync = async uri => {
            events.push(uri.url);
            if (options.error) { throw options.error; }
            return {
                statusCode: options.status || 200,
                reasonPhrase: options.status ? 'Forbidden' : 'OK',
                isSuccessStatusCode: !options.status,
                content: { readAsStringAsync: async () => {
                    if (options.bodyError) { throw options.bodyError; }
                    return options.body || '{"images":[{"url":"/today.jpg"}]}';
                } },
                close() { events.push('response-close'); }
            };
        };
    } } };
    return events;
}

test('status zero retries exact URL through native HTTP and releases resources', async () => {
    const context = load(() => Promise.reject({ status: 0, readyState: 4 }));
    const events = nativeHttp(context);
    const result = await context.requestBingMetadata('https://www.bing.com/test?mkt=en-US&_ts=123');
    assert.equal(result.status, 200);
    assert.match(result.responseText, /today.jpg/);
    assert.ok(events.includes('https://www.bing.com/test?mkt=en-US&_ts=123'));
    assert.ok(events.some(event => Array.isArray(event) && event[0] === 'If-Modified-Since'));
    assert.ok(events.includes('response-close'));
    assert.ok(events.includes('client-close'));
    assert.match(events.at(-1), /WinRT HttpClient/);
});

test('XHR success avoids native retry', async () => {
    const response = { status: 200, responseText: '{}' };
    const context = load(() => Promise.resolve(response));
    assert.equal(await context.requestBingMetadata('url'), response);
});

for (const options of [
    { error: { number: -2147012721, message: 'secure failure' } },
    { status: 403, body: 'Access denied' },
    { bodyError: Error('body read failed') }
]) {
    test('native failure preserves both diagnostics and closes resources: ' + JSON.stringify(options), async () => {
        const context = load(() => Promise.reject({ status: 0, readyState: 4 }));
        const events = nativeHttp(context, options);
        await assert.rejects(context.requestBingMetadata('test-url'), error => {
            const message = context.formatBingRequestError(error, 'test-url');
            assert.match(message, /XHR：/);
            assert.match(message, /WinRT：/);
            if (options.error) { assert.match(message, /HRESULT: 0x80072F8F/); }
            if (options.status) { assert.match(message, /403 Forbidden/); }
            if (options.bodyError) { assert.match(message, /body read failed/); }
            return true;
        });
        assert.ok(events.includes('client-close'));
        if (!options.error) { assert.ok(events.includes('response-close')); }
    });
}

test('status zero and inaccessible native properties do not hide the original failure', () => {
    const error = { status: 0, readyState: 4, getAllResponseHeaders() { throw Error('unavailable'); } };
    for (const name of ['responseText', 'statusText', 'responseURL']) {
        Object.defineProperty(error, name, { get() { throw Error('unavailable'); } });
    }
    const result = load().formatBingRequestError(error, 'test-url');
    assert.match(result, /未取得 HTTP 响应/);
    assert.ok(!result.includes("readyState"));
});

test('diagnostic output bounds response size and handles non-XHR errors', () => {
    const context = load();
    const result = context.formatBingRequestError({ status: 502, responseText: 'x'.repeat(5000) }, 'url');
    assert.ok(!result.includes('x'.repeat(100)));
    assert.ok(result.length < 250);
    assert.match(context.formatBingRequestError(Error('connection failed'), 'url'), /connection failed/);
    assert.doesNotThrow(() => context.formatBingRequestError(null, 'url'));
});

test('foreground configures native timeout and reports HTTP failure before local fallback', async () => {
    let options;
    const context = load(request => {
        options = request;
        return Promise.reject({ status: 403, statusText: 'Forbidden', readyState: 4 });
    });
    const events = [];
    context.displayError = message => events.push(message);
    context.useLocalBackground = () => events.push('local');
    await context.getBingWallpaper();
    const xhr = {};
    options.customRequestInitializer(xhr);
    assert.equal(xhr.timeout, 20000);
    assert.match(options.url, /mkt=en-US/);
    assert.match(events[0], /403 Forbidden/);
    assert.equal(events[1], 'local');
    assert.equal(context.useLocalImage, true);
});

test('observed connection failure has four short lines including fallback', () => {
    const result = load().formatBingRequestError({
        bingXhrError: { status: 0, readyState: 4 },
        bingNativeError: { number: -2147012867, message: 'Unknown runtime error' }
    }, 'https://www.bing.com/test?_ts=123') + '\n已使用默认背景。';
    assert.equal(result.split('\n').length, 4);
    assert.ok(result.length < 180);
    assert.match(result, /0x80072EFD/);
    assert.match(result, /无法连接服务器/);
    assert.ok(!result.includes('Unknown runtime error'));
    assert.ok(!result.includes('https://'));
});
