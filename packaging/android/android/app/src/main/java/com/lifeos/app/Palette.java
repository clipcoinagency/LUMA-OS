package com.lifeos.app;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;

import org.json.JSONObject;

/**
 * The colours a widget is drawn with. They come from the app's current theme (saved inside the day's summary as
 * "#AARRGGBB" strings), so the widgets follow Soft, Dark, Paper, Nebula … If the app has not published a theme yet,
 * a light or dark default is used, following the phone's own day/night setting.
 */
final class Palette {
    final int surface, text, text2, accent, accent2, onAccent, line, danger;
    /** Paper-style themes have hard edges: no rounded corners. */
    final boolean square;

    private Palette(int surface, int text, int text2, int accent, int accent2, int onAccent, int line, int danger, boolean square) {
        this.surface = surface;
        this.text = text;
        this.text2 = text2;
        this.accent = accent;
        this.accent2 = accent2;
        this.onAccent = onAccent;
        this.line = line;
        this.danger = danger;
        this.square = square;
    }

    static Palette from(Context ctx, JSONObject snap) {
        boolean night = (ctx.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        JSONObject t = snap == null ? null : snap.optJSONObject("theme");
        return new Palette(
            c(t, "surface", night ? 0xFF171B2B : 0xFFFFFFFF),
            c(t, "text", night ? 0xFFF3F5FB : 0xFF2A2025),
            c(t, "text2", night ? 0xFFAEB6CF : 0xFF655560),
            c(t, "accent", night ? 0xFFD27A94 : 0xFFA24F69),
            c(t, "accent2", night ? 0xFFB08CFF : 0xFF8A6FD1),
            c(t, "onAccent", night ? 0xFF1A0F14 : 0xFFFFFFFF),
            c(t, "line", night ? 0x55D27A94 : 0x55A24F69),
            c(t, "danger", night ? 0xFFFF8A8A : 0xFFB23C3C),
            t != null && t.optBoolean("square", false));
    }

    private static int c(JSONObject t, String key, int fallback) {
        if (t == null) return fallback;
        String s = t.optString(key, "");
        if (s.isEmpty()) return fallback;
        try {
            return Color.parseColor(s);
        } catch (IllegalArgumentException e) {
            return fallback;
        }
    }
}
