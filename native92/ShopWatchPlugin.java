package store.sungold.admin;

import android.content.Intent;
import android.os.Build;
import android.Manifest;
import android.content.pm.PackageManager;
import android.app.NotificationManager;
import android.util.Base64;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name="ShopWatch")
public class ShopWatchPlugin extends Plugin {
    @PluginMethod public void status(PluginCall call) {
        JSObject r=new JSObject();
        r.put("running",ShopWatch.current!=null);
        r.put("until",ShopWatch.until);
        r.put("health",ShopWatch.health);
        r.put("last",ShopWatch.last);
        call.resolve(r);
    }
    @PluginMethod public void stop(PluginCall call){
        getActivity().runOnUiThread(()->{
            ShopWatch.current=null;
            ShopWatch.until=0;
            getContext().stopService(new Intent(getContext(),ShopWatch.class));
            call.resolve();
        });
    }
    @PluginMethod public void begin(PluginCall call){
        getActivity().runOnUiThread(()->{
            if(ShopWatch.current!=null){call.reject("ابتدا دوره قبلی را متوقف کنید.");return;}
            try{
                if(Build.VERSION.SDK_INT>=33 && getContext().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
                    call.reject("مجوز اعلان لازم است.");return;
                }
                if(Build.VERSION.SDK_INT>=24&&!getContext().getSystemService(NotificationManager.class).areNotificationsEnabled()){
                    call.reject("اعلان‌های گوشی خاموش است.");return;
                }
                URL base=new URL(call.getString("site",""));
                if(!"https".equals(base.getProtocol())||base.getHost().isEmpty()||base.getUserInfo()!=null||base.getQuery()!=null||base.getRef()!=null)throw new IllegalArgumentException();
                String user=call.getString("user",""),pass=call.getString("pass","");
                int minutes=call.getInt("minutes",30),seconds=call.getInt("seconds",60);
                if(user.isEmpty()||pass.isEmpty()||(minutes!=30&&minutes!=60&&minutes!=120)||(seconds!=30&&seconds!=60&&seconds!=120))throw new IllegalArgumentException();
                String route="plain".equals(call.getString("restStyle"))?"/?rest_route=/bazar/v1/feed&limit=40":"/wp-json/bazar/v1/feed?limit=40";
                URL url=new URL(base.toString().replaceAll("/+$","")+route);
                String auth="Basic "+Base64.encodeToString((user+":"+pass).getBytes(StandardCharsets.UTF_8),Base64.NO_WRAP);
                ShopWatch.Session next=new ShopWatch.Session(url,auth,seconds,minutes);
                org.json.JSONArray seed=call.getArray("seed");
                if(seed==null||seed.length()>40)throw new IllegalArgumentException();
                for(int n=0;n<seed.length();n++)next.seen.add(seed.getString(n));
                ShopWatch.current=next;
                ShopWatch.health="starting";ShopWatch.last=0;ShopWatch.until=System.currentTimeMillis()+minutes*60000L;
                Intent i=new Intent(getContext(),ShopWatch.class);
                if(Build.VERSION.SDK_INT>=26)getContext().startForegroundService(i);else getContext().startService(i);
                call.resolve();
            }catch(Exception ex){
                ShopWatch.current=null;ShopWatch.until=0;
                call.reject("شروع ناموفق بود. اتصال HTTPS و محدودیت اجرای اندروید را بررسی کنید.");
            }
        });
    }
}
