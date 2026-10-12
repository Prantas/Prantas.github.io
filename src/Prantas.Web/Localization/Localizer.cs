using Microsoft.JSInterop;

namespace Prantas.Web.Localization;

/// <summary>
/// Minimal two-language localizer. The site is one page of copy, so a keyed
/// dictionary (see <see cref="Strings"/>) is simpler than resx + culture
/// switching, and it needs no ICU data in the WASM payload.
/// </summary>
public sealed class Localizer(IJSRuntime js)
{
    public const string English = "en";
    public const string Greek = "el";

    public string Lang { get; private set; } = English;

    /// <summary>The language the toggle button switches to.</summary>
    public string OtherLang => Lang == English ? Greek : English;

    public event Action? Changed;

    /// <summary>Text for <paramref name="key"/> in the current language; the key itself if it is missing.</summary>
    public string this[string key] => Strings.Get(key, Lang);

    public string Format(string key, params object[] args) => string.Format(this[key], args);

    /// <summary>Resolves the saved or browser language. Call once before the first render.</summary>
    public async Task InitAsync()
    {
        try
        {
            await using var module = await js.InvokeAsync<IJSObjectReference>("import", "./js/lang.js");
            var lang = await module.InvokeAsync<string>("getInitialLang");
            Lang = lang == Greek ? Greek : English;
            await module.InvokeVoidAsync("applyLang", Lang);
        }
        catch (JSException)
        {
            // No JS, no persistence: stay on English.
        }
    }

    public async Task SetAsync(string lang)
    {
        if (lang == Lang) return;

        Lang = lang == Greek ? Greek : English;
        Changed?.Invoke();

        try
        {
            await using var module = await js.InvokeAsync<IJSObjectReference>("import", "./js/lang.js");
            await module.InvokeVoidAsync("saveLang", Lang);
            await module.InvokeVoidAsync("applyLang", Lang);
        }
        catch (JSException)
        {
        }
    }
}
