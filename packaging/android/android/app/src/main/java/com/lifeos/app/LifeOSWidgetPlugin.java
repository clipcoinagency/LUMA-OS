package com.lifeos.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The bridge between the app (web code) and the home-screen widgets. */
@CapacitorPlugin(name = "LifeOSWidget")
public class LifeOSWidgetPlugin extends Plugin {

    /** The app hands over today's summary as JSON text; the widgets redraw from it. */
    @PluginMethod
    public void update(PluginCall call) {
        String json = call.getString("json");
        if (json == null) {
            call.reject("No snapshot given");
            return;
        }
        WidgetStore.save(getContext(), json);
        WidgetStore.refresh(getContext());
        call.resolve();
    }

    /** Where a widget tap wants Life OS to go (for example "#/do/add-task"); empty when there is nothing pending. */
    @PluginMethod
    public void takeRoute(PluginCall call) {
        JSObject out = new JSObject();
        out.put("route", MainActivity.takePendingRoute());
        call.resolve(out);
    }
}
