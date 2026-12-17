package com.bhulanerp.app;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ShareInPlugin.class);
        // The SMS reader is only in the "SMS" build of the app (it needs the READ_SMS permission).
        try {
            @SuppressWarnings("unchecked")
            Class<? extends Plugin> sms = (Class<? extends Plugin>) Class.forName("com.bhulanerp.app.SmsReaderPlugin");
            registerPlugin(sms);
        } catch (ClassNotFoundException ignored) { }
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        keepShared(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        keepShared(intent);
    }

    /** Text shared from another app (e.g. an SMS) waits for the web app to take it. */
    private void keepShared(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (text == null || text.trim().isEmpty()) return;
        ShareInPlugin.pending = text;
        if (getBridge() != null) getBridge().triggerWindowJSEvent("bhulanShare");
    }
}
