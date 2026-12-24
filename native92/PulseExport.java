package store.sungold.admin;

import android.app.Activity;
import android.content.Intent;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.JSObject;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;

@CapacitorPlugin(name="PulseExport")
public class PulseExport extends Plugin {
    @PluginMethod public void save(PluginCall call) {
        String name=call.getString("name","");
        if (!name.matches("[A-Za-z0-9_-]+[.](png|zip|csv|txt)")) {call.reject("نام فایل معتبر نیست"); return;}
        Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(name.endsWith(".zip")?"application/zip":name.endsWith(".png")?"image/png":name.endsWith(".csv")?"text/csv":"text/plain");
        intent.putExtra(Intent.EXTRA_TITLE,name);
        startActivityForResult(call,intent,"writeDocument");
    }
    @ActivityCallback private void writeDocument(PluginCall call, ActivityResult result) {
        if(call==null)return;
        Intent data=result.getData();
        if(result.getResultCode()!=Activity.RESULT_OK||data==null||data.getData()==null){call.reject("ذخیره لغو شد");return;}
        new Thread(()->{
            try(OutputStream out=getContext().getContentResolver().openOutputStream(data.getData(),"wt")){
                if(out==null)throw new java.io.IOException();
                out.write(Base64.decode(call.getString("data",""),Base64.DEFAULT));
                out.flush();
            }catch(Exception e){call.reject("ذخیره انجام نشد");return;}
            call.resolve(new JSObject());
        }).start();
    }
}
