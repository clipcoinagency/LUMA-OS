package com.lifeos.app;

import org.json.JSONArray;
import org.json.JSONObject;

/** What is safe to spend today, and the next bills due. Shows a hint when the Finance area is off. */
public class MoneyWidgetProvider extends ListWidgetProvider {
    @Override String title() { return "MONEY"; }
    @Override String openRoute() { return "#/finance"; }
    @Override String addRoute() { return null; }
    @Override int requestBase() { return 40; }
    @Override String emptyHint() { return "No bills coming up."; }

    @Override
    void fill(JSONObject snap, Content c) {
        JSONObject m = snap.optJSONObject("money");
        if (m == null) {
            c.head = "Finance is off";
            c.sub = "turn it on in Life OS";
            c.rows.add(new Row("", "Money details show here once Finance is on.", MUTED));
            return;
        }
        String safe = m.optString("safe", "");
        boolean hasSafe = !safe.isEmpty() && !"null".equals(safe);
        c.head = hasSafe ? safe : "Bills & spending";
        c.sub = "bills coming up";
        JSONArray bills = array(m, "bills");
        for (int i = 0; i < bills.length(); i++) {
            JSONObject b = bills.optJSONObject(i);
            if (b == null) continue;
            String due = b.optString("due", "");
            boolean late = due.toLowerCase().contains("overdue");
            c.rows.add(new Row(due, b.optString("name", "") + " · " + b.optString("amount", ""), late ? LATE : NORMAL));
        }
    }
}
