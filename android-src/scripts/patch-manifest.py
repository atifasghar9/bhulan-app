"""Adds Bhulan's permissions and the "Share to Bhulan" intent to the generated AndroidManifest.xml.
Usage: python3 patch-manifest.py <AndroidManifest.xml> <main|sms>"""
import sys

path, variant = sys.argv[1], sys.argv[2]
s = open(path).read()
perms = [
    'android.permission.CAMERA',                # QR / barcode scanning, receipt photos
    'android.permission.ACCESS_FINE_LOCATION',  # attendance check-in
    'android.permission.ACCESS_COARSE_LOCATION',
]
if variant == 'sms':
    perms.append('android.permission.READ_SMS')  # JazzCash / Easypaisa SMS reader (SMS build only)
lines = ''.join(f'\n    <uses-permission android:name="{p}" />' for p in perms)
lines += '\n    <uses-feature android:name="android.hardware.camera" android:required="false" />'
anchor = '<uses-permission android:name="android.permission.INTERNET" />'
assert anchor in s, 'INTERNET permission line not found'
s = s.replace(anchor, anchor + lines, 1)
# Lets the user share text (an SMS) to the app: long-press > Share > Bhulan ERP.
share = '''
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="text/plain" />
            </intent-filter>
'''
launcher_end = '<category android:name="android.intent.category.LAUNCHER" />\n            </intent-filter>'
assert launcher_end in s, 'launcher intent-filter not found'
s = s.replace(launcher_end, launcher_end + '\n' + share, 1)
open(path, 'w').write(s)
print('manifest patched for', variant)
