package io.github.retireledger;

import android.os.Bundle;
import android.view.ViewGroup.MarginLayoutParams;
import android.webkit.WebView;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // 자체 플러그인은 super.onCreate 전에 등록해야 웹 화면에서 보인다
        registerPlugin(SmsReaderPlugin.class);
        super.onCreate(savedInstanceState);
        fitWebViewToKeyboard();
    }

    /**
     * 안드로이드 15+ 전체 화면(edge-to-edge)에서는 키보드가 올라와도 화면이 줄지 않아 입력칸을 가린다.
     * Capacitor의 여백 처리(상태 표시줄·내비게이션 바)를 대신하면서 키보드 높이도 아래 여백에 넣는다
     * → 웹 화면 높이가 키보드 위까지로 줄어 아래에 붙은 입력 시트가 키보드 위로 올라온다.
     */
    private void fitWebViewToKeyboard() {
        WebView webView = getBridge() == null ? null : getBridge().getWebView();
        if (webView == null) return;
        ViewCompat.setOnApplyWindowInsetsListener(webView, (v, windowInsets) -> {
            Insets bars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            MarginLayoutParams mlp = (MarginLayoutParams) v.getLayoutParams();
            mlp.leftMargin = bars.left;
            mlp.rightMargin = bars.right;
            mlp.topMargin = bars.top;
            mlp.bottomMargin = Math.max(bars.bottom, ime.bottom);
            v.setLayoutParams(mlp);
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(webView);
    }
}
