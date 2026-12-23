using System;
using System.Drawing;
using System.IO;
using System.Diagnostics;
using System.Threading;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

class ZoodWindow : Form {
 [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
 [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h,int key,ref int value,int size);
 [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr handle);
 [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr handle,int cmd);
 [DllImport("user32.dll")] static extern bool ReleaseCapture();
 [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr handle,int message,IntPtr wParam,IntPtr lParam);
 WebView2 web=new WebView2();
 void ToggleMaximized(){
  if(WindowState==FormWindowState.Maximized){WindowState=FormWindowState.Normal;return;}
  var screen=Screen.FromControl(this);
  var bounds=screen.WorkingArea;
  bounds.Offset(-screen.Bounds.Left,-screen.Bounds.Top);
  MaximizedBounds=bounds;
  WindowState=FormWindowState.Maximized;
 }
 void BeginWindowMove(int hit){
  if((Control.MouseButtons & MouseButtons.Left)==0)return;
  if(WindowState==FormWindowState.Maximized && hit!=2)return;
  ReleaseCapture();
  var pos=Cursor.Position;
  SendMessage(Handle,0x00A1,(IntPtr)hit,(IntPtr)((pos.Y<<16)|(pos.X&65535)));
 }
 Process service;
 string origin="";
 [STAThread] static void Main(){
  SetProcessDPIAware();
  using(var mutex=new Mutex(false,@"Local\ZoodAI_Desktop_2")){
   bool own=false;
   try{own=mutex.WaitOne(0);}catch(AbandonedMutexException){own=true;}
   if(!own){
    foreach(Process p in Process.GetProcessesByName("ZoodAI.Desktop")){
     if(p.MainWindowHandle!=IntPtr.Zero){ShowWindow(p.MainWindowHandle,9);SetForegroundWindow(p.MainWindowHandle);return;}
    }
    return;
   }
   Application.EnableVisualStyles();
   Application.Run(new ZoodWindow());
   mutex.ReleaseMutex();
  }
 }
 ZoodWindow(){
  Text="ZoodAI "+Application.ProductVersion; Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
  StartPosition=FormStartPosition.CenterScreen;
  FormBorderStyle=FormBorderStyle.None;
  MinimumSize=new Size(720,530);
  var work=Screen.PrimaryScreen.WorkingArea;
  Size=new Size(Math.Min(1390,work.Width-35),Math.Min(900,work.Height-30));
  BackColor=Color.FromArgb(22,23,26);
  web.Dock=DockStyle.Fill;web.DefaultBackgroundColor=BackColor;Controls.Add(web);
  Shown+=OpenApp;
  FormClosed+=delegate{if(service!=null&&!service.HasExited){service.StandardInput.Close();}};
 }
 async void OpenApp(object sender,EventArgs args){
  try{
   int corners=2;DwmSetWindowAttribute(Handle,33,ref corners,4);
   int dark=1;DwmSetWindowAttribute(Handle,20,ref dark,4);
   var dir=AppDomain.CurrentDomain.BaseDirectory;
  var si=new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"nodejs","node.exe"),"--experimental-sqlite --no-warnings main.cjs --native");
   si.CreateNoWindow=true;si.UseShellExecute=false;si.WorkingDirectory=dir;
   si.RedirectStandardOutput=true;si.RedirectStandardInput=true;
   si.EnvironmentVariables.Remove("NODE_OPTIONS");si.EnvironmentVariables.Remove("NODE_PATH");
   service=Process.Start(si);
   var addressTask=service.StandardOutput.ReadLineAsync();
   var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"ZoodAI","View"));
   await web.EnsureCoreWebView2Async(env);
   string url=await addressTask;
   if(String.IsNullOrEmpty(url)||!url.StartsWith("http://127.0.0.1:"))throw new Exception("ZoodAI could not start the local service.");
   origin=new Uri(url).GetLeftPart(UriPartial.Authority);
   var core=web.CoreWebView2;
   core.Settings.AreDevToolsEnabled=false;core.Settings.AreHostObjectsAllowed=false;core.Settings.IsPasswordAutosaveEnabled=false;core.Settings.IsGeneralAutofillEnabled=false;
   core.Settings.IsStatusBarEnabled=false;
   core.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
   core.NavigationStarting+=(s,e)=>{if(!e.Uri.StartsWith(origin+"/"))e.Cancel=true;};
   core.NewWindowRequested+=(s,e)=>{
    e.Handled=true; Uri u;
    if(Uri.TryCreate(e.Uri,UriKind.Absolute,out u)&&u.Scheme=="https"&&(e.IsUserInitiated||u.Host=="auth.openai.com"||u.Host=="chatgpt.com"||u.Host=="auth0.openai.com"))
     Process.Start(new ProcessStartInfo(u.AbsoluteUri){UseShellExecute=true});
   };
   core.WebMessageReceived+=(s,e)=>{
    if(!e.Source.StartsWith(origin+"/"))return;
    string msg=e.TryGetWebMessageAsString();
    if(msg.StartsWith("count=")){int n;if(Int32.TryParse(msg.Substring(6),out n))Text="ZoodAI "+Application.ProductVersion+"   ·   Codex ("+n+")";return;}
    if(msg=="ready"&&!Text.Contains("Codex (")){Text="ZoodAI "+Application.ProductVersion;return;}
    if(msg=="windowClose"){BeginInvoke(new Action(Close));return;}
    if(msg=="windowMinimize"){WindowState=FormWindowState.Minimized;return;}
    if(msg=="windowMaximize"){ToggleMaximized();return;}
    if(msg=="windowDrag"){BeginInvoke(new Action(()=>BeginWindowMove(2)));return;}
    if(msg.StartsWith("windowResize:")){
     int hit;
     if(int.TryParse(msg.Substring(13),out hit)&&hit>=10&&hit<=17)
      BeginInvoke(new Action(()=>BeginWindowMove(hit)));
     return;
    }
    if(msg!="folder")return;
    BeginInvoke(new Action(()=>{using(var picker=new FolderBrowserDialog()){
     picker.Description="ZoodAI   /   Select project folder";picker.ShowNewFolderButton=true;
     if(picker.ShowDialog(this)==DialogResult.OK)core.PostWebMessageAsString(picker.SelectedPath);
    }}));
   };
   core.Navigate(url);
  }catch(Exception ex){MessageBox.Show(ex.Message,"ZoodAI");Close();}
 }
}

