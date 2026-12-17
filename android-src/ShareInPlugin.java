package com.bhulanerp.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Bhulan ERP: text shared into the app (e.g. a JazzCash SMS: long-press > Share > Bhulan ERP).
 * Needs no permission. MainActivity keeps the text; the web app takes it once.
 */
@CapacitorPlugin(name = "ShareIn")
public class ShareInPlugin extends Plugin {
    static String pending = null;

    @PluginMethod
    public void has(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("value", pending != null);
        call.resolve(ret);
    }

    @PluginMethod
    public void take(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("text", pending);
        pending = null;
        call.resolve(ret);
    }
}
