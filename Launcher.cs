using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Threading;
using System.Windows.Forms;

internal static class Launcher
{
    const string Url = "http://127.0.0.1:18746/";
    static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Python = Path.Combine(Root, @".venv\Scripts\python.exe");

    static Process Start(string file, string args)
    {
        return Process.Start(new ProcessStartInfo(file, args) {
            WorkingDirectory = Root, UseShellExecute = false, CreateNoWindow = true
        });
    }

    static void Run(string file, string args)
    {
        using (var process = Start(file, args)) {
            process.WaitForExit();
            if (process.ExitCode != 0) throw new Exception("Falló la preparación de Python. Revisa los pasos de instalación en README.md.");
        }
    }

    static bool Ready()
    {
        try {
            var request = (HttpWebRequest)WebRequest.Create(Url);
            request.Proxy = null;
            request.Timeout = 900;
            using (var response = request.GetResponse())
            using (var reader = new StreamReader(response.GetResponseStream()))
                return reader.ReadToEnd().Contains("<title>Azur Lane Explorer</title>");
        } catch (WebException) { return false; }
    }

    static void Prepare()
    {
        if (!File.Exists(Path.Combine(Root,"server.py")))
            throw new Exception("Coloca el ejecutable en la carpeta del proyecto, junto a server.py.");
        if (!File.Exists(Python)) Run("py.exe","-3.12 -m venv .venv");
        using (var probe = Start(Python,"-c \"import UnityPy,numpy,scipy,skimage,trimesh,PIL\"")) {
            probe.WaitForExit();
            if (probe.ExitCode != 0) Run(Python,"-m pip install -r requirements.txt");
        }
    }

    [STAThread]
    static int Main(string[] args)
    {
        bool check = Array.IndexOf(args,"--check") >= 0;
        try {
            using (var gate = new Mutex(false,@"Local\AzurLaneExplorerLauncher")) {
                try { if (!gate.WaitOne(TimeSpan.FromMinutes(5))) throw new Exception("Otra instancia sigue preparando el programa."); }
                catch (AbandonedMutexException) { }
                try {
                    if (!Ready()) {
                        Prepare();
                        using (var server = Start(Python,"server.py")) {
                            var timer = Stopwatch.StartNew();
                            while (!Ready()) {
                                if (server.HasExited || timer.Elapsed.TotalSeconds > 60)
                                    throw new Exception("El servidor local no pudo iniciar. Comprueba el puerto 18746.");
                                Thread.Sleep(250);
                            }
                        }
                    }
                } finally { gate.ReleaseMutex(); }
            }
            if (!check) {
                string edge = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),@"Microsoft\Edge\Application\msedge.exe");
                if (File.Exists(edge)) Start(edge,"--app="+Url).Dispose();
                else Process.Start(new ProcessStartInfo(Url){UseShellExecute=true});
            }
            return 0;
        } catch (Exception error) {
            if (!check) MessageBox.Show(error.Message+"\n\nPara la primera instalación necesitas Python 3.12 con el lanzador py y conexión a Internet.","Azur Lane Explorer",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}
