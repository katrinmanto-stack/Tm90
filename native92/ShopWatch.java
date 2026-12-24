package store.sungold.admin;

import android.app.*;
import android.content.*;
import android.os.*;
import android.net.Uri;
import android.media.AudioAttributes;
import android.content.pm.ServiceInfo;
import androidx.core.app.NotificationCompat;
import java.io.*;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

public class ShopWatch extends Service {
    static final class Session {
        final URL url; final String auth; final int seconds,minutes;
        final LinkedHashSet<String> seen=new LinkedHashSet<>();
        Session(URL url,String auth,int seconds,int minutes){
            this.url=url;this.auth=auth;this.seconds=seconds;this.minutes=minutes;
        }
    }
    static volatile Session current;
    static volatile long until,last;
    static volatile String health="off";
    private Session owner;
    private static final int ID=9100;
    private final Handler timer=new Handler(Looper.getMainLooper());
    private final ScheduledExecutorService executor=Executors.newSingleThreadScheduledExecutor();
    private NotificationManager manager;
    private volatile HttpsURLConnection connection;
    private volatile boolean stopped;
    private int failures=0;
    @Override public IBinder onBind(Intent intent){return null;}
    private void channels(){
        manager=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);
        if(Build.VERSION.SDK_INT<26)return;
        NotificationChannel progress=new NotificationChannel("watch92","پایش فعال",NotificationManager.IMPORTANCE_LOW);
        progress.setSound(null,null);
        NotificationChannel events=new NotificationChannel("updates92","رویدادهای فروشگاه",NotificationManager.IMPORTANCE_HIGH);
        NotificationChannel muted=new NotificationChannel("quiet92","رویدادهای بی‌صدا",NotificationManager.IMPORTANCE_LOW);
        muted.setSound(null,null);
        NotificationChannel sale=new NotificationChannel("sale92","صدای فروش",NotificationManager.IMPORTANCE_HIGH);
        sale.setSound(tone(),new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
        manager.createNotificationChannels(Arrays.asList(progress,events,muted,sale));
    }
    private Uri tone(){return Uri.parse("android.resource://"+getPackageName()+"/raw/sg91_sale");}
    private NotificationCompat.Builder common(String channel,String title,String body){
        Intent i=new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent open=PendingIntent.getActivity(this,0,i,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        return new NotificationCompat.Builder(this,channel).setSmallIcon(android.R.drawable.ic_dialog_info)
          .setContentIntent(open).setContentTitle(title).setContentText(body)
          .setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setOnlyAlertOnce(true);
    }
    private Notification progress(String text){
        PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,ShopWatch.class).setAction("STOP"),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        return common("watch92","سان‌گلد · فروشگاه فعال",text).setOngoing(true).setSilent(true)
          .addAction(android.R.drawable.ic_menu_close_clear_cancel,"توقف",stop).build();
    }
    @Override public int onStartCommand(Intent intent,int flags,int startId){
        if(intent==null||"STOP".equals(intent.getAction())||current==null){finishWatch("off");return START_NOT_STICKY;}
        if(owner==current)return START_NOT_STICKY;
        owner=current;
        try{
            channels();
            Notification n=progress("در حال دریافت فهرست اعلان‌ها");
            if(Build.VERSION.SDK_INT>=29)startForeground(ID,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(ID,n);
            timer.postDelayed(()->finishWatch("expired"),owner.minutes*60000L);
            executor.execute(this::poll);
        }catch(Exception e){finishWatch("blocked");}
        return START_NOT_STICKY;
    }
    private JSONObject read() throws Exception{
        HttpsURLConnection c=(HttpsURLConnection)owner.url.openConnection();
        connection=c;
        try{
            c.setInstanceFollowRedirects(false);c.setConnectTimeout(10000);c.setReadTimeout(12000);
            c.setUseCaches(false);c.setRequestProperty("Accept","application/json");
            c.setRequestProperty("Authorization",owner.auth);
            int code=c.getResponseCode();
            if(code==401||code==403)throw new SecurityException();
            if(code!=200)throw new IOException();
            try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] buf=new byte[4096];int n;
                while((n=in.read(buf))!=-1){if(out.size()+n>1048576||stopped)throw new IOException();out.write(buf,0,n);}
                return new JSONObject(out.toString("UTF-8"));
            }
        }finally{c.disconnect();connection=null;}
    }
    private void poll(){
        if(stopped||owner!=current)return;
        if(System.currentTimeMillis()>=until){timer.post(()->finishWatch("expired"));return;}
        int delay=owner.seconds;
        try{
            JSONObject response=read();
            JSONArray rows=response.getJSONArray("items");
            if(stopped||owner!=current)return;
            String sound=response.optString("sound","default");
            List<JSONObject> fresh=new ArrayList<>();
            for(int i=rows.length()-1;i>=0;i--){
                JSONObject row=rows.getJSONObject(i);
                String key=row.getString("id");
                if(owner.seen.add(key)&&row.optBoolean("notify",false))fresh.add(row);
            }
            while(owner.seen.size()>400)owner.seen.remove(owner.seen.iterator().next());
            if(stopped||owner!=current)return;
            if(fresh.size()>3)post("summary"+fresh.get(0).optString("id"),fresh.size()+" اعلان تازه","مرکز اعلان‌ها را بررسی کنید.",sound,false);
            else for(JSONObject r:fresh)post(r.optString("id"),r.optString("title"),r.optString("sub"),sound,r.optString("id").endsWith("-processing"));
            last=System.currentTimeMillis();failures=0;health="online";
            manager.notify(ID,progress("بررسی هر "+owner.seconds+" ثانیه · تا "+android.text.format.DateFormat.getTimeFormat(this).format(new Date(until))));
        }catch(SecurityException ex){timer.post(()->finishWatch("permission"));return;}
        catch(Exception ex){
            if(stopped||owner!=current)return;
            health="retry";delay=Math.min(300,owner.seconds*(1<<Math.min(3,++failures)));
            try{manager.notify(ID,progress("ارتباط برقرار نشد · تلاش دوباره تا "+delay+" ثانیه"));}catch(Exception ignored){}
        }
        if(!stopped&&owner==current)executor.schedule(this::poll,delay,TimeUnit.SECONDS);
    }
    private void post(String key,String title,String sub,String sound,boolean paid){
        if(stopped||current!=owner)return;
        boolean silent="silent".equals(sound),sale=paid&&"sale".equals(sound);
        NotificationCompat.Builder b=common(silent?"quiet92":sale?"sale92":"updates92",title,sub).setAutoCancel(true);
        if(silent)b.setSilent(true);
        else if(Build.VERSION.SDK_INT<26){if(sale)b.setSound(tone());else b.setDefaults(Notification.DEFAULT_SOUND);}
        manager.notify(key,92,b.build());
    }
    @Override public void onTimeout(int startId,int fgsType){finishWatch("expired");}
    private void finishWatch(String reason){
        stopped=true;
        if(current==owner||current==null){current=null;until=0;health=reason;}
        stopForeground(true);stopSelf();
    }
    @Override public void onDestroy(){
        stopped=true;timer.removeCallbacksAndMessages(null);executor.shutdownNow();
        if(owner==current&&owner!=null){current=null;until=0;health="off";}
        HttpsURLConnection c=connection;
        if(c!=null)new Thread(c::disconnect).start();
        super.onDestroy();
    }
}
