package com.lifegaming.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.lifegaming.app.widget.PontePlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PontePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
