package com.almadinajeweller.app;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        /*
         * The app's own plugins, for the long-press shortcuts and for saving a
         * visiting card to Contacts. Registered before super.onCreate, which is
         * where the bridge is built and the plugins it knows about are loaded;
         * one added afterwards would not exist to the page. The npm plugins are
         * found through capacitor.plugins.json and need no line here.
         */
        registerPlugin(AppShortcutsPlugin.class);
        registerPlugin(NewContactPlugin.class);
        super.onCreate(savedInstanceState);

        /*
         * Back is a step back through the WebView's history, which is how the
         * app's screens, its drawer, an open piece and the website's pages all
         * expect to be left (mobile/app/src/lib/views.ts). Capacitor does not
         * do this on its own: without it, back closes the app from anywhere.
         *
         * With nowhere left to go it stands aside for one press, and Android
         * closes the app the way it always does. Enabled again straight after,
         * because that press only puts the app in the background.
         */
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView page = getBridge().getWebView();
                if (page.canGoBack()) {
                    page.goBack();
                    return;
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }
}
