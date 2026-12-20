package io.github.retireledger;

import android.Manifest;
import android.content.ContentResolver;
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

import org.json.JSONException;

import java.util.HashSet;
import java.util.Set;

/**
 * 문자 읽기(받은 문자함). 화이트리스트 발신번호(카드사·은행)의 문자만 돌려주고 나머지는 읽자마자 버린다.
 * - SMS: content://sms/inbox
 * - 긴 문자(LMS/MMS): content://mms/inbox (발신번호는 addr 표, 글은 part 표)
 * RCS(채팅+)는 제조사 저장소라 여기서 읽지 못할 수 있다.
 * 문자는 기기 밖으로 보내지 않는다(앱의 웹 화면으로만 넘김).
 */
@CapacitorPlugin(
    name = "SmsReader",
    permissions = { @Permission(alias = "sms", strings = { Manifest.permission.READ_SMS }) }
)
public class SmsReaderPlugin extends Plugin {

    private static String digits(String s) {
        return s == null ? "" : s.replaceAll("\\D", "");
    }

    /** 국가번호(+82 → 0)를 떼고 비교한다. 1588-xxxx 같은 대표번호는 그대로. */
    private static boolean matches(String address, Set<String> senders) {
        String d = digits(address);
        if (d.startsWith("82") && d.length() > 9) d = "0" + d.substring(2);
        return senders.contains(d);
    }

    @PluginMethod
    public void read(PluginCall call) {
        if (getPermissionState("sms") != PermissionState.GRANTED) {
            call.reject("문자 읽기 권한이 없어요", "PERMISSION");
            return;
        }
        long since = call.getLong("since", 0L);
        Set<String> senders = new HashSet<>();
        JSArray arr = call.getArray("senders", new JSArray());
        try {
            for (int i = 0; i < arr.length(); i++) senders.add(digits(arr.getString(i)));
        } catch (JSONException e) {
            call.reject("발신번호 목록이 잘못됐어요");
            return;
        }
        JSArray out = new JSArray();
        int sms = 0, mms = 0;
        try {
            sms = readSms(since, senders, out);
        } catch (Exception e) {
            // 한쪽 저장소가 실패해도 다른 쪽은 읽는다
        }
        try {
            mms = readMms(since, senders, out);
        } catch (Exception e) {
            // 위와 같음
        }
        JSObject ret = new JSObject();
        ret.put("messages", out);
        ret.put("sms", sms);
        ret.put("mms", mms);
        call.resolve(ret);
    }

    private int readSms(long since, Set<String> senders, JSArray out) {
        ContentResolver cr = getContext().getContentResolver();
        int n = 0;
        try (Cursor c = cr.query(Uri.parse("content://sms/inbox"),
                new String[] { "address", "date", "body" },
                "date > ?", new String[] { String.valueOf(since) }, "date ASC")) {
            if (c == null) return 0;
            while (c.moveToNext()) {
                String address = c.getString(0);
                if (!matches(address, senders)) continue;
                JSObject m = new JSObject();
                m.put("sender", digits(address));
                m.put("receivedAt", c.getLong(1));
                m.put("text", c.getString(2) == null ? "" : c.getString(2));
                m.put("box", "sms");
                out.put(m);
                n++;
            }
        }
        return n;
    }

    private int readMms(long since, Set<String> senders, JSArray out) {
        ContentResolver cr = getContext().getContentResolver();
        int n = 0;
        // MMS 날짜는 초 단위
        try (Cursor c = cr.query(Uri.parse("content://mms/inbox"),
                new String[] { "_id", "date" },
                "date > ?", new String[] { String.valueOf(since / 1000) }, "date ASC")) {
            if (c == null) return 0;
            while (c.moveToNext()) {
                String id = c.getString(0);
                String address = mmsSender(cr, id);
                if (!matches(address, senders)) continue;
                JSObject m = new JSObject();
                m.put("sender", digits(address));
                m.put("receivedAt", c.getLong(1) * 1000L);
                m.put("text", mmsText(cr, id));
                m.put("box", "mms");
                out.put(m);
                n++;
            }
        }
        return n;
    }

    /** 보낸 사람 = addr 표의 type 137(FROM). */
    private String mmsSender(ContentResolver cr, String id) {
        try (Cursor c = cr.query(Uri.parse("content://mms/" + id + "/addr"),
                new String[] { "address" }, "type = 137", null, null)) {
            if (c != null && c.moveToFirst()) return c.getString(0);
        }
        return "";
    }

    /** 글 = part 표에서 text/plain 조각을 이어 붙인다. */
    private String mmsText(ContentResolver cr, String id) {
        StringBuilder sb = new StringBuilder();
        try (Cursor c = cr.query(Uri.parse("content://mms/part"),
                new String[] { "_id", "ct", "text" }, "mid = ?", new String[] { id }, null)) {
            if (c == null) return "";
            while (c.moveToNext()) {
                if (!"text/plain".equals(c.getString(1))) continue;
                String t = c.getString(2);
                if (t == null) t = partData(cr, c.getString(0));
                if (sb.length() > 0) sb.append('\n');
                sb.append(t);
            }
        }
        return sb.toString();
    }

    private String partData(ContentResolver cr, String partId) {
        try (java.io.InputStream in = cr.openInputStream(Uri.parse("content://mms/part/" + partId))) {
            if (in == null) return "";
            java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int r;
            while ((r = in.read(buf)) > 0) bos.write(buf, 0, r);
            return bos.toString("UTF-8");
        } catch (Exception e) {
            return "";
        }
    }
}
