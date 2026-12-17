package com.bhulanerp.app;

import android.Manifest;
import android.database.Cursor;
import android.net.Uri;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Bhulan ERP: reads Easypaisa / JazzCash messages from the phone's SMS inbox.
 * Only messages from the given senders are returned; nothing is sent anywhere by
 * this code. The web app shows each one and the user confirms before saving.
 */
@CapacitorPlugin(name = "SmsReader", permissions = { @Permission(alias = "sms", strings = { Manifest.permission.READ_SMS }) })
public class SmsReaderPlugin extends Plugin {

    @PluginMethod
    public void inbox(PluginCall call) {
        if (getPermissionState("sms") != PermissionState.GRANTED) {
            requestPermissionForAlias("sms", call, "smsPermissionDone");
            return;
        }
        read(call);
    }

    @PermissionCallback
    private void smsPermissionDone(PluginCall call) {
        if (getPermissionState("sms") == PermissionState.GRANTED) read(call);
        else call.reject("SMS permission denied");
    }

    private void read(PluginCall call) {
        long since = call.getDouble("since", 0.0).longValue();
        int limit = call.getInt("limit", 150);
        List<String> senders = new ArrayList<>();
        try {
            JSArray arr = call.getArray("senders", new JSArray());
            for (int i = 0; i < arr.length(); i++) senders.add(arr.getString(i).toLowerCase(Locale.ROOT));
        } catch (Exception ignored) { }

        JSArray out = new JSArray();
        Cursor c = null;
        try {
            c = getContext().getContentResolver().query(Uri.parse("content://sms/inbox"),
                new String[] { "_id", "address", "body", "date" }, "date > ?", new String[] { String.valueOf(since) }, "date DESC");
            int n = 0;
            while (c != null && c.moveToNext() && n < limit) {
                String address = c.getString(1) == null ? "" : c.getString(1);
                String a = address.toLowerCase(Locale.ROOT);
                boolean ok = senders.isEmpty();
                for (String s : senders) if (a.contains(s)) { ok = true; break; }
                if (!ok) continue;
                JSObject o = new JSObject();
                o.put("id", c.getString(0));
                o.put("address", address);
                o.put("body", c.getString(2));
                o.put("date", c.getLong(3));
                out.put(o);
                n++;
            }
        } catch (Exception e) {
            call.reject("Could not read SMS: " + e.getMessage());
            return;
        } finally {
            if (c != null) c.close();
        }
        JSObject ret = new JSObject();
        ret.put("messages", out);
        call.resolve(ret);
    }
}
