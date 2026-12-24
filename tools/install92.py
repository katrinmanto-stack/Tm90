from pathlib import Path
import shutil
root=Path('android/app/src/main')
package=root/'java/store/sungold/admin'
main=package/'MainActivity.java'
if not main.exists():raise RuntimeError('Generate Capacitor Android project first')
main.write_text("""package store.sungold.admin;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState){
        registerPlugin(ShopWatchPlugin.class);
        registerPlugin(PulseExport.class);
        super.onCreate(savedInstanceState);
    }
}
""")
for f in Path('native92').glob('*.java'):shutil.copyfile(f,package/f.name)
manifest=root/'AndroidManifest.xml'
s=manifest.read_text()
if 'android:name=".ShopWatch"' not in s:
 s=s.replace('</application>','<service android:name=".ShopWatch" android:exported="false" android:foregroundServiceType="dataSync" />\n    </application>')
for name in ['POST_NOTIFICATIONS','FOREGROUND_SERVICE','FOREGROUND_SERVICE_DATA_SYNC']:
 permission='android.permission.'+name
 if '"'+permission+'"' not in s:s=s.replace('</manifest>','    <uses-permission android:name="'+permission+'"/>\n</manifest>')
assert 'android:name=".ShopWatch"' in s
manifest.write_text(s)

sound=root/'res/raw/sg91_sale.wav'
sound.parent.mkdir(exist_ok=True,parents=True)
shutil.copyfile('native92/sg91_sale.wav',sound)
