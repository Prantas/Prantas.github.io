using System.Reflection;

namespace Prantas.Web;

public static class AppInfo
{
    /// <summary>The version from Prantas.Web.csproj, e.g. "0.6.0". InformationalVersion carries a "+&lt;commit&gt;" suffix, which is dropped.</summary>
    public static readonly string Version =
        (typeof(AppInfo).Assembly
            .GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion ?? "unknown")
        .Split('+')[0];

    /// <summary>Release page for this version. Tags are the bare semver, with no "v" prefix.</summary>
    public static string ReleaseUrl =>
        $"https://forge.filoxenio.org/Prantas/com.prantas/releases/tag/{Version}";
}
