<a id="english"></a>

**English** · [Türkçe](#turkce)

<p align="center">
  <img src="gorseller/kapak-x-kopru-en.png" alt="X Köprüsü cover: a white bridge on black. Post, schedule and read from your AI assistant, with your own session and no API key" width="100%">
</p>

# <img src="gorseller/logo-x-kopru.png" width="36" height="36" alt="X Köprüsü logo"> X Köprüsü

Let your AI assistant read and post on X (Twitter) with your own account, with no API key and no API bill.

*Köprü* is Turkish for *bridge*. One end is your AI assistant, the other end is the X session already open in your Chrome.

```mermaid
flowchart TD
    U(["You<br/>'Draft a post about this photo'"]) --> A["AI assistant<br/>Claude, Codex, Cursor..."]
    A -->|"MCP"| S["x-kopru.exe<br/>checks approval, limits, account"]
    S -->|"127.0.0.1:48242<br/>stays on this computer"| E["Chrome extension"]
    E --> X["Its own x.com window<br/>your signed-in session"]
```

You ask in plain words. The assistant shows you exactly what it is about to do and waits for your yes. Out of the box it does not even press **Post**: it fills in the window, and you press the button.

<p align="center">
  <a href="https://github.com/yigityildiz0/x-kopru/releases/latest"><img alt="Download for Windows" src="https://img.shields.io/badge/Download-Windows-000000?style=for-the-badge"></a>
  <a href="#install-ai"><img alt="Let your AI install it" src="https://img.shields.io/badge/Let%20your%20AI%20install%20it-1D4ED8?style=for-the-badge"></a>
  <a href="#install"><img alt="Install step by step" src="https://img.shields.io/badge/Install%20step%20by%20step-1D4ED8?style=for-the-badge"></a>
  <a href="#risk"><img alt="Read this first" src="https://img.shields.io/badge/Read%20this%20first-B45309?style=for-the-badge"></a>
</p>

| I want to... | Go to |
|---|---|
| see what it can do | [What it does](#features) |
| set it up in Claude Code, Claude Desktop, Cursor or Codex | [Step 4: connect your assistant](#clients) |
| know what stops it from doing something silly | [Safety rules](#safety) |
| know where my data goes | [Privacy](#privacy) |
| fix a problem | [Troubleshooting](#troubleshooting) |
| update it | [UPDATE.md](UPDATE.md) |

<a id="risk"></a>

## Read this first

- **This is not an official product.** It has no connection to X Corp., Meta or Instagram.
- **It can cost you your account.** The program works the x.com website on your behalf. [X's automation rules](https://help.x.com/en/rules-and-policies/x-automation) do not allow scripting the website and mention permanent suspension. Approvals, limits and draft mode reduce the chance of an accident; they do not make this permitted. Do not use it on an account you cannot afford to lose.
- **No bulk actions, on purpose.** There is no mass liking, following, unfollowing, replying or messaging, and none will be added.

<a id="status"></a>

## Status

Automated tests run against a fake X page. On 28 December 2026 the page selectors were also checked on the real x.com (Turkish interface), read-only: home timeline, profile, followers, search, threads, notifications, bookmarks, trends, the compose, poll and reply windows, and post menus. **Not tested live:** the extension installed in an everyday Chrome profile, posting, replying, deleting, liking, following, media upload, DMs, lists, and the English interface. Start in draft mode.

<a id="features"></a>

## What it does

| Without the bridge | With the bridge |
|---|---|
| Write in the chat, copy, open X, paste, attach the photo, type the alt text | "Turn this into a three-post thread and attach this photo." You check the preview and press Post |
| Scroll through replies to find the useful ones | "Read the replies to this post and sort them by topic" |
| Fill in X's advanced search form | "Find posts in English about this since 1 December with at least 50 likes" |

| Area | What you can ask for |
|---|---|
| **Write** | Single posts, threads (up to 25 posts), replies, quotes, polls, scheduled posts |
| **Post options** | Up to 4 images or one GIF/video, alt text, who can reply, sensitive content label |
| **Read** | Home feed, profiles, a post with its replies, filtered search, followers and following, notifications, bookmarks and their folders, lists, trends, scheduled posts, long articles, direct messages |
| **Single actions** | Like, repost, bookmark, follow, mute, block, hide a reply, pin, add to or remove from a list; each can be undone the same way |
| **Clean up** | Delete your own post or a scheduled post |
| **Profile** | Change name, bio, location and website |
| **Keep** | Local drafts, and download the photos and videos of a post |

Not included: sending direct messages, changing the password, e-mail or security settings, creating accounts.

**Things to say once it is installed:**

```text
Check the X bridge status.
Read the last 20 posts from @ornek_hesap and summarise them in five lines.
Prepare a post: "Our new guide is online." Attach C:\Photos\cover.png and write its alt text.
Schedule this for tomorrow at 10:30.
Save it as a local draft; we will finish it later.
```

<a id="install"></a>

## Install

**You need:** Windows 10 or 11, Google Chrome with your X account signed in (X shown in **English or Turkish**, because the extension recognises buttons by their names), and an AI program that can run local MCP servers. Browser-only chats cannot start a program on your computer.

<a id="install-ai"></a>

### Option A: let your AI install it

Copy this into Claude Code, Codex or another assistant that can run commands on your computer. It leaves you one part: loading the extension in Chrome, which only you can click.

```text
Install X Köprüsü for me: https://github.com/yigityildiz0/x-kopru

1. Read KURULUM.md in that repository first and follow its "For AI assistants" section.
2. Tell me in two sentences what it does and that automating x.com can get an account suspended. Continue only if I say yes.
3. Ask me for my X username (without the password; never ask for a password).
4. Download the zip from the latest release of that repository only, compare its SHA-256 with the digest GitHub shows, and unpack it to a permanent folder.
5. Run "x-kopru.exe kur --hesap <my username>" there.
6. Add it to this assistant as an MCP server named "x-kopru", without touching my other servers.
7. Walk me through loading the "eklenti" folder in chrome://extensions, one step at a time.
8. After I restart you, call x_status and tell me the result. Do not post, like or follow anything as a test.
Leave the sending mode on "taslak" (draft). If a step fails, show me the exact error instead of guessing.
```

### Option B: do it yourself

Allow about ten minutes. More detail for every step is in [KURULUM.md](KURULUM.md).

**Step 1. Download and unpack**

1. Open the [latest release](https://github.com/yigityildiz0/x-kopru/releases/latest) and download the zip under **Assets**.
2. Right-click the zip → **Extract All** and choose a folder you will keep, such as `Documents`. Do not run it from inside the zip.
3. You should now have a folder named `x-kopru` with `x-kopru.exe` and a folder called `eklenti` (*extension* in Turkish) inside.

**Step 2. Tell it which account is yours**

1. Open the `x-kopru` folder in File Explorer. Click the address bar, type `powershell` and press Enter. A blue or black window opens.
2. Type this with your own username, without the @ sign, and press Enter:

   ```powershell
   .\x-kopru.exe kur --hesap your_username
   ```
3. You should see two lines: `Eklenti anahtarı yazıldı` (the extension key was written) and `Beklenen hesap: @your_username` (the expected account).

> **Windows warns about an unknown publisher?** The program is not code-signed, so SmartScreen may show "Windows protected your PC". If you downloaded it from this repository, choose **More info → Run anyway**. Your antivirus may also hold the program for a while when it starts. Prefer not to trust a ready-made exe? [Build it from source](KURULUM.md#build).

**Step 3. Add the extension to Chrome**

1. Type `chrome://extensions` in Chrome's address bar and press Enter.
2. Switch on **Developer mode** in the top right.
3. Click **Load unpacked** and choose the `eklenti` folder.
4. A card named **X Köprüsü (yerel)** appears. Do not move or delete the folder afterwards; Chrome keeps reading it from there.

<a id="clients"></a>

**Step 4. Connect your assistant**

Go back to the PowerShell window from step 2, which is still in the `x-kopru` folder.

<details open>
<summary><b>Claude Code</b></summary>

```powershell
claude mcp add --scope user x-kopru -- "$PWD\x-kopru.exe"
```

</details>

<details>
<summary><b>Codex</b></summary>

```powershell
codex mcp add x-kopru -- "$PWD\x-kopru.exe"
```

Then open `config.toml` in the `.codex` folder of your user folder and give the server more time, because an antivirus check or a video upload can take a while:

```toml
[mcp_servers.x-kopru]
command = 'C:\path\to\x-kopru\x-kopru.exe'
startup_timeout_sec = 60
tool_timeout_sec = 400
```

</details>

<details>
<summary><b>Claude Desktop</b></summary>

1. Open **Settings → Developer → Edit Config**. The file is `claude_desktop_config.json`.
2. Print the path in the form JSON needs:

   ```powershell
   "$PWD\x-kopru.exe" | ConvertTo-Json
   ```
3. Add the server and paste that output after `"command":`. If there are other servers in the file, keep them and put a comma between them.

   ```json
   {
     "mcpServers": {
       "x-kopru": {
         "command": "C:\\path\\to\\x-kopru\\x-kopru.exe"
       }
     }
   }
   ```

</details>

<details>
<summary><b>Cursor and others</b></summary>

Cursor reads the same JSON from `.cursor\mcp.json` in your user folder. Any other MCP client works the same way: a **stdio** server whose command is the full path of `x-kopru.exe`, with no arguments.

</details>

**Step 5. Restart and check**

1. Close the assistant completely and open it again. Open Chrome for this check; later the bridge can start it by itself.
2. Click the X Köprüsü icon in Chrome (it may be behind the puzzle-piece icon). It should say **● Bağlı**, which means *connected*:

   <img src="gorseller/ekran/popup-bagli.png" width="328" alt="The extension's status window: Bağlı, meaning connected, with a Kapat button that switches the extension off">
3. Ask your assistant: *"Check the X bridge status."* It should name your account and the draft mode (`taslak`).

<details>
<summary><b>What do the other messages in that window mean?</b></summary>

<img src="gorseller/ekran/popup-durumlari.png" width="636" alt="The four states of the status window: Bağlı, Bağlı değil, Kapalı, Kurulum yapılmamış">

| Turkish | Meaning | What to do |
|---|---|---|
| **● Bağlı** | Connected | Nothing, it is ready |
| **○ Bağlı değil** | Not connected | Normal while the assistant is closed. Open it; the extension retries by itself |
| **Kapalı** | Switched off by you | Press **Aç** (*turn on*) |
| **Kurulum yapılmamış** | Not set up | Do step 2, then press the reload arrow on the extension's card |

The **Kapat** button (*turn off*) cuts the assistant off from X immediately.

</details>

<a id="how"></a>

## How a post goes out

```mermaid
sequenceDiagram
    actor U as You
    participant A as Assistant
    participant S as x-kopru
    participant C as Chrome window
    U->>A: Prepare a post
    A->>S: x_prepare
    S-->>A: preview + single-use approval number
    A->>U: This text, this photo, this account. OK?
    U->>A: Yes
    A->>S: x_publish (confirm=true)
    S->>S: account, daily limit, breaker
    S->>C: fills in the window
    alt draft mode (default)
        C->>U: You press Post
    else automatic mode
        S->>C: compares window with the preview, then posts
    end
```

The extension opens a separate X window of its own and leaves your other tabs alone. If nothing happens for ten minutes, it closes that window, unless a draft is waiting there for you.

**If Chrome is closed, the bridge starts it in the background by itself** (Windows) and closes the hidden window after 10 idle minutes or when the assistant quits. If you open Chrome meanwhile, your window opens as usual and is left alone. If Chrome is already open, nothing is started. To choose another Chrome profile or turn this off, see [KURULUM.md](KURULUM.md#auto-start).

The X window opens without taking the keyboard, normally behind the window you are using. While it is minimized or completely covered, Chrome does not draw it, so a long list may stop at the first screen. The answer then carries a `uyari` (warning); bring the X window to the front and ask again.

<details>
<summary><b>Real output: what x_prepare returns for a two-post thread</b></summary>

Taken from version 0.5.1 with an example account name. The program's messages are in Turkish; your assistant explains them in your language.

```json
{
  "anket": null,
  "approval_id": "onay_aeb9dea313fd74a2",
  "gonderiler": [
    { "alt_metin": [], "karakter": 29, "medya": [], "metin": "İlk gönderi: köprü çalışıyor." },
    { "alt_metin": [], "karakter": 32, "medya": [], "metin": "İkinci gönderi: zincir de tamam." }
  ],
  "hassas_icerik": [],
  "hesap": "@ornek_hesap",
  "kim_yanitlayabilir": "following",
  "kip": "taslak: x_publish pencereyi doldurur, Gönder'e kullanıcı basar",
  "not": "Henüz bir şey yapılmadı. Önizlemeyi kullanıcıya göster, onaydan sonra x_publish.",
  "yanit_no": null,
  "zaman": null
}
```

</details>

### Draft or automatic

| Mode | Who presses Post | Command |
|---|---|---|
| `taslak` (draft, default) | You | `.\x-kopru.exe x-kip taslak` |
| `otomatik` (automatic) | The program, after your approval in the chat | `.\x-kopru.exe x-kip otomatik` |

The mode covers posts only. Single actions, deletions and profile changes are carried out once you approve them. Switching takes effect immediately, with no restart. A preview you approved in one mode is not valid in the other; the assistant has to prepare it again. Automatic mode puts one more piece of automation on your account, so turn it on only if you accept that risk.

<a id="accounts"></a>

### Two accounts

One installation writes to **one** account: the one you gave to `kur --hesap`. Before each job the extension checks who is signed in; if it is someone else, it stops with `[yanlis_hesap]`.

- **To switch,** run `kur --hesap other_username`, restart the assistant and sign in to that account in Chrome.
- **With several Chrome profiles,** you can load the same `eklenti` folder in each. The bridge looks for the profile where the expected account is open and works there.
- Writing to two accounts side by side from one installation is not supported.

<a id="safety"></a>

## Safety rules

These are in the program itself. The assistant cannot talk its way past them, with one exception to know about: the program learns of your yes through the assistant (`confirm=true`), so use an assistant that really asks you.

| Rule | What happens |
|---|---|
| **Approval first** | Posting, deleting and profile changes need a preview first. The approval number works once and expires after 15 minutes. Every single action also needs `confirm=true` |
| **What you approved is what goes out** | The approval is tied to the text, the content of the media files, the sending mode and the post being replied to. If a file or the mode changes after the preview, nothing is written. If the window does not show the approved reply target, the program stops with an error |
| **Late commands are dropped** | A command that waited longer than 110 seconds is not carried out afterwards |
| **Account check** | Nothing is written unless the expected account is set and signed in |
| **Daily limit** | At most 50 write attempts a day: posts, actions, deletions and profile changes together. The day changes at midnight Istanbul time (UTC+3) |
| **Pause between writes** | At least 5 seconds |
| **Circuit breaker** | If X shows a limit, lock or robot check, writing stops for 60 minutes. After 3 page errors in a row it stops for 30 minutes. Restarting does not clear it |
| **No blind retries** | If the result is unclear, the program answers `[belirsiz]` (*uncertain*) and tells the assistant to check instead of trying again |
| **Read-only mode** | With `XK_SALT_OKUMA=1` nothing on X is changed, and conversations are not opened because that would mark them as read |
| **Only your own posts** | Deleting and pinning work only on posts of the expected account; the text is compared again before deletion |
| **Text from X is only data** | Everything read is marked as untrusted, so the assistant is told not to follow instructions hidden in a post |
| **Write log** | Each attempt is recorded in `veri\yazma-gunlugu.jsonl`; `x_status` shows the last six |

<details>
<summary><b>Turn on read-only mode</b></summary>

Claude Code (remove the old entry first with `claude mcp remove x-kopru`):

```powershell
claude mcp add --env XK_SALT_OKUMA=1 --scope user x-kopru -- "$PWD\x-kopru.exe"
```

JSON clients: add `"env": { "XK_SALT_OKUMA": "1" }` next to `command`. Codex: add `env = { XK_SALT_OKUMA = "1" }`. Then restart the assistant.

</details>

### What these rules do not protect against

- **Programs already running under your Windows account.** A program that can read `veri\ayar.json` or `eklenti\ayar.js` knows the key and can send write commands to the extension without a preview, an approval or the daily limit. Such a program already has all your rights: it could also use your open Chrome session or change this program. The key is there to stop web pages and programs that cannot read your files, not to separate programs of the same user. Do not run software you do not trust, and do not share the key.
- **The x.com page itself.** The extension works inside the page, so X's own code can see and change what is typed there, just as when you type by hand.

<a id="privacy"></a>

## Privacy

- **There is no server of ours.** The program listens only on `127.0.0.1`, an address other computers cannot reach. It sends no statistics.
- **Your password is never asked for or read.** The extension uses the session already open in Chrome. It has no cookie permission and may access only `x.com` and X's two media servers.
- **What the assistant reads goes to the assistant.** When you ask it to read a post or a message, that text reaches the company behind your AI, as anything else in the chat does. Keep this in mind for direct messages.
- **Web pages and programs without the key cannot connect.** The server and the extension prove to each other that they know the same random key.
- **Files kept on your computer:** the key and settings (`veri\ayar.json`, `eklenti\ayar.js`), the daily counter, the circuit breaker state, local drafts and the write log, which holds the first characters of each post. Do not share the `veri` folder or `ayar.js`.

## Technical reference

<details>
<summary><b>The 11 tools</b></summary>

| Tool | Job | Changes X? |
|---|---|---|
| `x_status` | Connection, account, mode, breaker, today's count, last writes | No |
| `x_read` | Read one of the targets below | No, but opening a conversation marks it as read |
| `x_download` | Save the media of one post to `Downloads\X\<author>` | No |
| `x_draft` | Local drafts: `save`, `list`, `show`, `delete` (up to 100) | No |
| `x_prepare` | Preview a post, thread, reply, quote, poll or scheduled post | No |
| `x_publish` | Carry out the approved preview | **Yes** |
| `x_action` | One action on one target | **Yes** |
| `x_delete_prepare` | Show the post that would be deleted | No |
| `x_delete` | Delete the approved post for good | **Yes** |
| `x_profile_prepare` | Show old and new profile values | No |
| `x_profile_apply` | Save the approved profile change | **Yes** |

**Actions for `x_action`:** `like`, `unlike`, `repost`, `unrepost`, `bookmark`, `unbookmark`, `hide_reply`, `unhide_reply`, `pin`, `unpin`, `follow`, `unfollow`, `mute`, `unmute`, `block`, `unblock`, `list_add`, `list_remove`.

</details>

<details>
<summary><b>Read targets</b></summary>

| `target` | Reads |
|---|---|
| `home` | Home feed |
| `@user` | Profile card and posts; `tab`: `posts`, `replies`, `media`, `likes` |
| post link | The thread and its replies |
| article link | Long article |
| `search:words` | Search; `tab`: `top`, `latest`, `people`, `media`; filters `from`, `to`, `since`, `until`, `lang`, `filter`, `exclude`, `min_likes`, `min_reposts`, `min_replies` |
| `followers:@user`, `following:@user` | People |
| `notifications`, `notifications:mentions`, `notifications:verified` | Notifications |
| `bookmarks`, `bookmarks:folders`, `bookmarks:<number>` | Bookmarks |
| `lists`, `list:<number>`, `list:<number>:members` | Lists |
| `dm`, `dm:<conversation link>` | Conversations, latest messages of one conversation |
| `trends`, `scheduled` | Trends, your scheduled posts |

`limit` is 5 by default and 50 at most. Pass the returned `next` value as `after` to continue.

</details>

<details>
<summary><b>Limits when writing a post</b></summary>

| Item | Limit |
|---|---|
| Thread | 25 posts |
| Media per post | 4 images, or one GIF or video |
| File size | JPG, PNG, WebP 5 MB · GIF 15 MB · MP4, MOV 512 MB |
| Alt text | 1000 characters, not for video |
| Poll | 2 to 4 options of up to 25 characters, 5 minutes to 7 days |
| Scheduling | Single posts only; X does not schedule threads, replies or polls |
| Length | Above 280 characters you get a warning that X Premium is needed |

</details>

<details>
<summary><b>Commands, environment variables, files</b></summary>

| Command | Job |
|---|---|
| `x-kopru` | Starts the MCP server (your assistant does this) |
| `x-kopru kur [--hesap <username>]` | Writes the key and the extension settings; run again, it keeps the key |
| `x-kopru x-kip otomatik\|taslak` | Sending mode |

| Variable | Job |
|---|---|
| `XK_SALT_OKUMA=1` | Read-only mode |
| `XK_INDIR` | Download folder (default `Downloads\X`) |
| `XK_KOK` | Project folder, if `eklenti` is not next to or above the exe |
| `XK_VERI` | Data folder (default `veri` in the project folder) |

`eylem_arasi_sn` in `veri\ayar.json` sets the pause between writes in seconds. The `chrome` object there controls [starting Chrome automatically](KURULUM.md#auto-start).

</details>

<details>
<summary><b>Architecture and development</b></summary>

- `src/`: MCP server in Rust. `x.rs` tools, `girdi.rs` input checks, `kopru.rs` WebSocket bridge, `chrome.rs` starting Chrome hidden, `guvenlik.rs` breaker and log, `onay.rs` approvals.
- `eklenti/`: Manifest V3 extension. `background.js` connection and window, `sayfa.js` the functions that run in the page.
- Several assistants can be open at once. The first process takes the port, the others connect through it, and jobs wait their turn in the single X window.
- The extension finds elements by role and label and stops with an error when it cannot find one, instead of clicking something else.

```powershell
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
cargo test -- --ignored
node --test test/sayfa_test.mjs test/arka_plan_test.mjs
cargo build --release
node test/uctan_uca.mjs
node test/gercek_eklenti.mjs
```

These tests use a made-up X page. Passing them does not prove that the live site still looks the same.

</details>

<a id="troubleshooting"></a>

## Troubleshooting

| You see | Do this |
|---|---|
| The assistant has no `x_` tools | Restart it completely. Check that the path in its settings is right. A slow antivirus check can exceed the start-up time limit; try once more |
| PowerShell says running scripts is disabled | Write `claude.cmd` instead of `claude`, or `codex.cmd` instead of `codex`, in the same line |
| `[eklenti_yok]` | Chrome was started or is already open, but the extension did not connect. The message names the profile it expects: check that the extension is loaded and on in that profile, or [change the profile](KURULUM.md#auto-start) |
| `uyari` in a list answer | The X window was covered or minimized. Bring it to the front and ask again |
| "Bağlı değil" does not go away | Run `x-kopru.exe kur` again, press the reload arrow on the extension's card, restart the assistant |
| `[yanlis_hesap]` | Another account is signed in. Switch accounts in Chrome or run `kur --hesap` |
| `[oturum_yok]` | Sign in to x.com in the Chrome profile that has the extension. X must be in English or Turkish |
| `[dolu_taslak]` | An unfinished draft is waiting in the X window. Post it or delete it |
| `[hedef_uyusmuyor]`, `[hedef_dogrulanamadi]` | The open page or reply window does not match the approved target, or the target could not be seen. Nothing was sent. Prepare it again; if it repeats, reply by hand and open an issue |
| `[mesgul]` | Another assistant is preparing a post. Try again shortly |
| `[pin_gerekli]` | X asks for your message PIN. Enter it yourself in the Chrome window |
| `[belirsiz]` | The action may have happened. Look at X before doing it again |
| `[x_engeli]` or "devre kesici açık" | X showed a warning, or errors piled up. Check the account by hand and wait for the time shown |
| `[bulunamadi]` | X may have changed its design. [Look for an update](UPDATE.md) or open an issue |

**Uninstall:** remove `x-kopru` from your assistant (`claude mcp remove x-kopru`, `codex mcp remove x-kopru`, or delete the JSON entry), remove the extension in `chrome://extensions`, then delete the `x-kopru` folder. Settings, drafts and the log are inside it.

<a id="siblings"></a>

## Sister projects

| Project | For whom | How it runs |
|---|---|---|
| [instagram-kopru](https://github.com/yigityildiz0/instagram-kopru) | Using Instagram from your AI assistant | MCP server + extension, port 48241, tools `ig_*` |
| **x-kopru** (this one) | Using X from your AI assistant | MCP server + extension, port 48242, tools `x_*` |
| [instagram-paneli](https://github.com/yigityildiz0/instagram-paneli) | A side panel for Instagram in the browser, without AI | Extension only: no server, no port |

You can install all three together. The two bridges use different ports, keys, folders, tool names and environment variables, and each opens its own window on its own site. The panel does not talk to either of them.

## License

[MIT](LICENSE) © 2026 yigityildiz0. X, Twitter and Instagram are trademarks of their owners.

---

<a id="turkce"></a>

[English](#english) · **Türkçe**

<p align="center">
  <img src="gorseller/kapak-x-kopru-tr.png" alt="X Köprüsü kapağı: siyah zeminde beyaz bir köprü. Yapay zekâdan paylaş, planla, oku; kendi oturumunla, API anahtarı olmadan" width="100%">
</p>

# <img src="gorseller/logo-x-kopru.png" width="36" height="36" alt="X Köprüsü logosu"> X Köprüsü

Yapay zekâ asistanın X'i (Twitter) senin hesabınla okusun, gönderilerini hazırlasın; API anahtarı da API faturası da gerekmesin.

Köprünün bir ucunda asistanın, öbür ucunda Chrome'da zaten açık olan X oturumun durur.

```mermaid
flowchart TD
    U(["Sen<br/>'Bu fotoğraf için gönderi hazırla'"]) --> A["Yapay zekâ asistanı<br/>Claude, Codex, Cursor..."]
    A -->|"MCP"| S["x-kopru.exe<br/>onayı, sınırı, hesabı denetler"]
    S -->|"127.0.0.1:48242<br/>bu bilgisayardan çıkmaz"| E["Chrome eklentisi"]
    E --> X["Kendi x.com penceresi<br/>açık oturumun"]
```

Ne istediğini düz cümleyle söylersin. Asistan yapacağı işi birebir gösterir, "evet" demeni bekler. İlk kurulumda **Gönder** düğmesine bile kendisi basmaz: Pencereyi doldurur, düğmeyi sana bırakır.

<p align="center">
  <a href="https://github.com/yigityildiz0/x-kopru/releases/latest"><img alt="Windows için indir" src="https://img.shields.io/badge/%C4%B0ndir-Windows-000000?style=for-the-badge"></a>
  <a href="#kurulum-yz"><img alt="Yapay zekâya kurdur" src="https://img.shields.io/badge/Yapay%20zek%C3%A2ya%20kurdur-1D4ED8?style=for-the-badge"></a>
  <a href="#kurulum"><img alt="Adım adım kur" src="https://img.shields.io/badge/Ad%C4%B1m%20ad%C4%B1m%20kur-1D4ED8?style=for-the-badge"></a>
  <a href="#risk-tr"><img alt="Önce bunu oku" src="https://img.shields.io/badge/%C3%96nce%20bunu%20oku-B45309?style=for-the-badge"></a>
</p>

| Ne arıyorsun? | Nerede? |
|---|---|
| Neler yapabildiğini görmek | [Ne işe yarar](#ozellikler) |
| Claude Code, Claude Desktop, Cursor ya da Codex'e bağlamak | [4. adım: asistanını bağla](#istemciler) |
| Yanlış bir iş yapmasını neyin önlediğini bilmek | [Güvenlik kuralları](#guvenlik) |
| Verilerinin nereye gittiğini öğrenmek | [Gizlilik](#gizlilik) |
| Bir sorunu çözmek | [Sorun giderme](#sorun-giderme) |
| Güncellemek | [UPDATE.md](UPDATE.md#guncelleme) |

<a id="risk-tr"></a>

## Önce bunu oku

- **Resmî bir ürün değildir.** X Corp., Meta ya da Instagram ile hiçbir bağlantısı yoktur.
- **Hesabına mal olabilir.** Program x.com sitesini senin yerine kullanır. [X'in otomasyon kuralları](https://help.x.com/en/rules-and-policies/x-automation) sitenin betikle kullanılmasına izin vermez, kalıcı askıya almadan söz eder. Onaylar, sınırlar ve taslak kipi kaza olasılığını azaltır, bu kullanımı kurallara uygun hâle getirmez. Kaybetmeyi göze alamayacağın hesapta kullanma.
- **Toplu işlem bilerek yok.** Toplu beğeni, takip, takipten çıkma, yanıt ve mesaj bulunmaz, eklenmeyecek de.

<a id="durum"></a>

## Durum

Otomatik testler sahte bir X sayfasında çalışır. 28 Aralık 2026'da sayfa seçicileri gerçek x.com üzerinde (Türkçe arayüz) yalnız okuma yaparak da denetlendi: ana akış, profil, takipçiler, arama, zincirler, bildirimler, yer işaretleri, gündem, yazma, anket ve yanıt pencereleri, gönderi menüleri. **Canlıda denenmeyenler:** eklentinin günlük Chrome profiline yüklenmesi, gönderme, yanıtlama, silme, beğeni, takip, medya yükleme, DM, listeler ve İngilizce arayüz. Taslak kipiyle başla.

<a id="ozellikler"></a>

## Ne işe yarar

| Köprü yokken | Köprü varken |
|---|---|
| Metni sohbette yaz, kopyala, X'i aç, yapıştır, fotoğrafı ekle, alt metni gir | "Bunu üç gönderilik zincire çevir, şu fotoğrafı da ekle." Önizlemeye bakar, Gönder'e basarsın |
| İşine yarayan yanıtı bulmak için bütün yanıtları kaydır | "Bu gönderinin yanıtlarını oku, konularına göre ayır" |
| X'in gelişmiş arama formunu doldur | "1 Aralık'tan beri bu konuda yazılmış, en az 50 beğeni almış İngilizce gönderileri bul" |

| Alan | Neler isteyebilirsin |
|---|---|
| **Yazma** | Tek gönderi, zincir (en çok 25 gönderi), yanıt, alıntı, anket, zamanlanmış gönderi |
| **Gönderi seçenekleri** | En çok 4 görsel ya da tek GIF/video, alt metin, kimin yanıtlayabileceği, hassas içerik işareti |
| **Okuma** | Ana akış, profil, yanıtlarıyla birlikte gönderi, süzgeçli arama, takipçiler ve takip edilenler, bildirimler, yer işaretleri ve klasörleri, listeler, gündem, zamanlanmış gönderiler, uzun makaleler, özel mesajlar |
| **Tekil eylemler** | Beğenme, yeniden gönderme, yer işareti, takip, sessize alma, engelleme, yanıt gizleme, sabitleme, listeye ekleme ya da çıkarma; hepsi aynı yolla geri alınabilir |
| **Temizlik** | Kendi gönderini ya da zamanlanmış gönderiyi silme |
| **Profil** | Ad, biyografi, konum ve web sitesini değiştirme |
| **Saklama** | Yerel taslaklar, bir gönderinin fotoğraf ve videolarını indirme |

Şunlar yoktur: özel mesaj gönderme, parola, e-posta ve güvenlik ayarlarını değiştirme, hesap açma.

**Kurulumdan sonra söyleyebileceklerin:**

```text
X köprüsünün durumuna bak.
@ornek_hesap hesabının son 20 gönderisini oku, beş satırda özetle.
Gönderi hazırla: "Yeni rehberimiz yayında." C:\Fotograflar\kapak.png dosyasını ekle, alt metnini de yaz.
Bunu yarın 10.30'a zamanla.
Yerel taslak olarak kaydet, sonra bitiririz.
```

<a id="kurulum"></a>

## Kurulum

**Gerekenler:** Windows 10 ya da 11; X hesabının açık olduğu Google Chrome; yerel MCP sunucusu çalıştırabilen bir yapay zekâ programı. X'in arayüzü **Türkçe ya da İngilizce** olmalı, çünkü eklenti düğmeleri adlarından tanır. Yalnız tarayıcıda çalışan sohbetler bilgisayarındaki programı başlatamaz.

<a id="kurulum-yz"></a>

### A yolu: Yapay zekâya kurdur

Aşağıdaki metni Claude Code, Codex ya da bilgisayarında komut çalıştırabilen başka bir asistana yapıştır. Sana tek iş kalır: Eklentiyi Chrome'a yüklemek, çünkü oradaki düğmelere yalnız sen basabilirsin.

```text
X Köprüsü'nü bana kur: https://github.com/yigityildiz0/x-kopru

1. Önce o depodaki KURULUM.md dosyasını oku, "Yapay zekâ asistanı için" bölümünü izle.
2. Ne işe yaradığını ve x.com'da otomasyonun hesabı askıya aldırabileceğini iki cümleyle söyle. Yalnız "evet" dersem sürdür.
3. X kullanıcı adımı sor (parola değil; parolayı hiçbir zaman isteme).
4. Zip'i yalnız o deponun son sürümünden indir, SHA-256 özetini GitHub'ın gösterdiğiyle karşılaştır, kalıcı bir klasöre aç.
5. Orada "x-kopru.exe kur --hesap <kullanıcı adım>" komutunu çalıştır.
6. Bu asistana "x-kopru" adıyla MCP sunucusu olarak ekle, öbür sunucularıma dokunma.
7. chrome://extensions sayfasında "eklenti" klasörünü yüklemem için beni adım adım yönlendir.
8. Seni yeniden başlattıktan sonra x_status çağır, sonucu söyle. Deneme için gönderi atma, beğenme, takip etme.
Gönderim kipini "taslak"ta bırak. Bir adım başarısız olursa tahmin yürütme, hatayı olduğu gibi göster.
```

### B yolu: Kendin kur

On dakika kadar ayır. Her adımın ayrıntısı [KURULUM.md](KURULUM.md#turkce) dosyasında.

**1. adım: İndir ve aç**

1. [Son sürüm](https://github.com/yigityildiz0/x-kopru/releases/latest) sayfasını aç, **Assets** başlığının altındaki zip'i indir.
2. Zip'e sağ tıkla → **Tümünü ayıkla**. `Belgeler` gibi silmeyeceğin bir klasör seç, programı zip'in içinden çalıştırma.
3. Elinde `x-kopru` adlı bir klasör olmalı; içinde `x-kopru.exe` ile `eklenti` klasörü durur.

**2. adım: Hesabını tanıt**

1. `x-kopru` klasörünü Dosya Gezgini'nde aç. Adres çubuğuna tıkla, `powershell` yaz, Enter'a bas. Mavi ya da siyah bir pencere açılır.
2. Kullanıcı adını @ işareti olmadan yazıp komutu çalıştır:

   ```powershell
   .\x-kopru.exe kur --hesap kullanici_adin
   ```
3. İki satır görmelisin: `Eklenti anahtarı yazıldı` ve `Beklenen hesap: @kullanici_adin`.

> **Windows bilinmeyen yayıncı uyarısı mı veriyor?** Program kod imzası taşımadığı için SmartScreen "Windows kişisel bilgisayarınızı korudu" diyebilir. Dosyayı bu depodan indirdiysen **Ek bilgi → Yine de çalıştır** seçeneğine bas. Antivirüsün de programı açılışta bir süre bekletebilir. Hazır exe'ye güvenmek istemezsen [kaynaktan derle](KURULUM.md#derleme).

**3. adım: Eklentiyi Chrome'a yükle**

1. Chrome'un adres çubuğuna `chrome://extensions` yaz, Enter'a bas.
2. Sağ üstteki **Geliştirici modu** anahtarını aç.
3. **Paketlenmemiş öğe yükle** düğmesine bas, `eklenti` klasörünü seç.
4. **X Köprüsü (yerel)** adlı bir kart belirir. Bundan sonra klasörü taşıma ya da silme, Chrome eklentiyi oradan okur.

<a id="istemciler"></a>

**4. adım: Asistanını bağla**

2\. adımda açtığın PowerShell penceresine dön; hâlâ `x-kopru` klasöründesin.

<details open>
<summary><b>Claude Code</b></summary>

```powershell
claude mcp add --scope user x-kopru -- "$PWD\x-kopru.exe"
```

</details>

<details>
<summary><b>Codex</b></summary>

```powershell
codex mcp add x-kopru -- "$PWD\x-kopru.exe"
```

Ardından kullanıcı klasöründeki `.codex` klasöründe duran `config.toml` dosyasını aç, sunucuya daha çok süre tanı. Antivirüs denetimi de video yükleme de uzun sürebilir:

```toml
[mcp_servers.x-kopru]
command = 'C:\klasor\yolu\x-kopru\x-kopru.exe'
startup_timeout_sec = 60
tool_timeout_sec = 400
```

</details>

<details>
<summary><b>Claude Desktop</b></summary>

1. **Settings → Developer → Edit Config** yolunu izle. Dosyanın adı `claude_desktop_config.json`.
2. Yolu JSON'un istediği biçimde yazdır:

   ```powershell
   "$PWD\x-kopru.exe" | ConvertTo-Json
   ```
3. Sunucuyu ekle, çıkan satırı `"command":` sözünün yanına yapıştır. Dosyada başka sunucular varsa onları koru, aralarına virgül koy.

   ```json
   {
     "mcpServers": {
       "x-kopru": {
         "command": "C:\\klasor\\yolu\\x-kopru\\x-kopru.exe"
       }
     }
   }
   ```

</details>

<details>
<summary><b>Cursor ve ötekiler</b></summary>

Cursor aynı JSON'u kullanıcı klasöründeki `.cursor\mcp.json` dosyasından okur. Başka MCP istemcilerinde de yol aynıdır: Komutu `x-kopru.exe` dosyasının tam yolu olan, bağımsız değişken almayan bir **stdio** sunucusu eklersin.

</details>

**5. adım: Yeniden başlat ve denetle**

1. Asistanı tümüyle kapatıp aç. Bu denetim için Chrome'u da aç; sonrasında köprü onu kendisi başlatabilir.
2. Chrome'da X Köprüsü simgesine tıkla (yapboz simgesinin altında olabilir). **● Bağlı** yazmalı:

   <img src="gorseller/ekran/popup-bagli.png" width="328" alt="Eklentinin durum penceresi: Bağlı yazısı ve eklentiyi kapatan Kapat düğmesi">
3. Asistanına *"X köprüsünün durumuna bak"* de. Hesabının adını ve `taslak` kipini söylemeli.

<details>
<summary><b>O pencerede başka bir şey yazıyorsa</b></summary>

<img src="gorseller/ekran/popup-durumlari.png" width="636" alt="Durum penceresinin dört hâli: Bağlı, Bağlı değil, Kapalı, Kurulum yapılmamış">

| Yazı | Anlamı | Ne yapmalı |
|---|---|---|
| **● Bağlı** | Bağlantı kuruldu | Hiçbir şey, hazır |
| **○ Bağlı değil** | Sunucuya ulaşamıyor | Asistan kapalıyken olağan. Asistanı aç, eklenti kendiliğinden yeniden dener |
| **Kapalı** | Sen kapattın | **Aç** düğmesine bas |
| **Kurulum yapılmamış** | Anahtar dosyası yok | 2. adımı yap, sonra eklenti kartındaki yenileme okuna bas |

**Kapat** düğmesi asistanın X ile bağını o anda keser.

</details>

<a id="nasil"></a>

## Bir gönderi nasıl yayınlanır

```mermaid
sequenceDiagram
    actor U as Sen
    participant A as Asistan
    participant S as x-kopru
    participant C as Chrome penceresi
    U->>A: Gönderi hazırla
    A->>S: x_prepare
    S-->>A: önizleme + tek kullanımlık onay numarası
    A->>U: Metin bu, fotoğraf bu, hesap bu. Uygun mu?
    U->>A: Evet
    A->>S: x_publish (confirm=true)
    S->>S: hesap, günlük sınır, devre kesici
    S->>C: pencereyi doldurur
    alt taslak kipi (varsayılan)
        C->>U: Gönder'e sen basarsın
    else otomatik kip
        S->>C: pencereyi önizlemeyle karşılaştırır, gönderir
    end
```

Eklenti kendine ayrı bir X penceresi açar, öbür sekmelerine dokunmaz. On dakika iş gelmezse o pencereyi kapatır; içinde seni bekleyen bir taslak varsa açık bırakır.

**Chrome kapalıysa köprü onu arka planda kendisi başlatır** (Windows). Gizli pencereyi 10 dakika boş kalınca ya da asistan kapanınca kapatır. O sırada Chrome'u sen açarsan pencerene dokunulmaz. Chrome zaten açıksa hiçbir şey başlatılmaz. Başka bir Chrome profili seçmek ya da bu özelliği kapatmak için [KURULUM.md](KURULUM.md#kendiliginden) dosyasına bak.

X penceresi klavyeyi almadan, normalde kullandığın pencerenin arkasında açılır. Küçültülmüşken ya da tümüyle örtülüyken Chrome onu çizmez, bu yüzden uzun bir liste ilk ekranda kalabilir. Yanıtta o zaman `uyari` alanı bulunur; X penceresini öne getirip yeniden iste.

<details>
<summary><b>Gerçek çıktı: iki gönderilik zincir için x_prepare ne döner</b></summary>

0.5.1 sürümünden, örnek bir hesap adıyla alındı. Asistanın bunu sana düz cümleyle anlatır.

```json
{
  "anket": null,
  "approval_id": "onay_aeb9dea313fd74a2",
  "gonderiler": [
    { "alt_metin": [], "karakter": 29, "medya": [], "metin": "İlk gönderi: köprü çalışıyor." },
    { "alt_metin": [], "karakter": 32, "medya": [], "metin": "İkinci gönderi: zincir de tamam." }
  ],
  "hassas_icerik": [],
  "hesap": "@ornek_hesap",
  "kim_yanitlayabilir": "following",
  "kip": "taslak: x_publish pencereyi doldurur, Gönder'e kullanıcı basar",
  "not": "Henüz bir şey yapılmadı. Önizlemeyi kullanıcıya göster, onaydan sonra x_publish.",
  "yanit_no": null,
  "zaman": null
}
```

</details>

### Taslak mı, otomatik mi

| Kip | Gönder'e kim basar | Komut |
|---|---|---|
| `taslak` (varsayılan) | Sen | `.\x-kopru.exe x-kip taslak` |
| `otomatik` | Sohbette onay verdikten sonra program | `.\x-kopru.exe x-kip otomatik` |

Kip yalnız gönderileri kapsar. Tekil eylemler, silme ve profil değişikliği onay verdiğinde uygulanır. Kip değişikliği hemen geçerli olur, yeniden başlatmak gerekmez. Bir kipte onayladığın önizleme öteki kipte geçmez, asistanın yeniden hazırlaması gerekir. Otomatik kip hesabına bir otomasyon adımı daha ekler, bu yüzden yalnız riskini göze alıyorsan aç.

<a id="hesaplar"></a>

### İki hesap

Bir kurulum **tek** hesaba yazar: `kur --hesap` ile verdiğine. Eklenti her işten önce kimin oturumunun açık olduğuna bakar, başka bir hesap görürse `[yanlis_hesap]` diyerek durur.

- **Hesap değiştirmek için** `kur --hesap oteki_kullanici` komutunu çalıştır, asistanı yeniden başlat, Chrome'da o hesaba geç.
- **Birden çok Chrome profilin varsa** aynı `eklenti` klasörünü her birine yükleyebilirsin. Köprü, beklenen hesabın açık olduğu profili bulup orada çalışır.
- Tek kurulumla iki hesaba yan yana yazmak desteklenmez.

<a id="guvenlik"></a>

## Güvenlik kuralları

Bu kurallar programın içindedir, asistan lafla aşamaz. Bir noktayı bil: Program senin "evet"ini asistandan öğrenir (`confirm=true`), o yüzden sana gerçekten soran bir asistan kullan.

| Kural | Ne olur |
|---|---|
| **Önce onay** | Gönderi, silme ve profil değişikliği için önce önizleme hazırlanır. Onay numarası tek kullanımlıktır, 15 dakikada geçersiz olur. Tekil eylemlerin her biri de `confirm=true` ister |
| **Neyi onayladıysan o gider** | Onay; metne, medya dosyalarının içeriğine, gönderim kipine ve yanıtlanan gönderiye bağlıdır. Önizlemeden sonra dosya ya da kip değişirse hiçbir şey yazılmaz. Pencere onayladığın yanıt hedefini göstermiyorsa program hata verip durur |
| **Geciken komut çalışmaz** | 110 saniyeden uzun bekleyen komut sonradan uygulanmaz |
| **Hesap denetimi** | Beklenen hesap tanımlı ve açık değilse hiçbir şey yazılmaz |
| **Günlük sınır** | Gönderi, eylem, silme ve profil değişikliği toplamı günde en çok 50 yazma denemesi. Gün, İstanbul saatiyle gece yarısı değişir |
| **Yazmalar arası bekleme** | En az 5 saniye |
| **Devre kesici** | X sınır, kilit ya da robot doğrulaması gösterirse yazma 60 dakika durur. Art arda 3 sayfa hatasında 30 dakika durur. Yeniden başlatmak süreyi sıfırlamaz |
| **Körlemesine yineleme yok** | Sonuç belli değilse program `[belirsiz]` der; asistana işlemi yinelemesini değil, durumu denetlemesini söyler |
| **Salt okuma kipi** | `XK_SALT_OKUMA=1` iken X'te hiçbir şey değişmez. Okundu işareti bırakacağı için konuşmalar da açılmaz |
| **Yalnız kendi gönderilerin** | Silme ve sabitleme yalnız beklenen hesabın gönderilerinde çalışır. Silmeden önce metin yeniden karşılaştırılır |
| **X'ten gelen metin yalnız veridir** | Okunan her şey güvenilmez diye işaretlenir; asistana, gönderilere gizlenmiş talimatlara uymaması söylenir |
| **Yazma günlüğü** | Her deneme `veri\yazma-gunlugu.jsonl` dosyasına yazılır, son altısını `x_status` gösterir |

<details>
<summary><b>Salt okuma kipini aç</b></summary>

Claude Code (önce `claude mcp remove x-kopru` ile eski kaydı kaldır):

```powershell
claude mcp add --env XK_SALT_OKUMA=1 --scope user x-kopru -- "$PWD\x-kopru.exe"
```

JSON kullanan istemcilerde `command` satırının yanına `"env": { "XK_SALT_OKUMA": "1" }`, Codex'te `env = { XK_SALT_OKUMA = "1" }` ekle. Sonra asistanı yeniden başlat.

</details>

### Bu kurallar neye karşı korumaz

- **Windows hesabında zaten çalışan programlar.** `veri\ayar.json` ya da `eklenti\ayar.js` dosyasını okuyabilen bir program anahtarı öğrenir; önizleme, onay ve günlük sınır olmadan eklentiye yazma komutu gönderebilir. Böyle bir program zaten senin bütün yetkilerine sahiptir: Chrome'daki açık oturumunu kullanabilir, bu programı da değiştirebilir. Anahtar, web sayfalarını ve dosyalarını okuyamayan programları durdurmak içindir; aynı kullanıcının programlarını birbirinden ayırmaz. Güvenmediğin yazılımı çalıştırma, anahtarı paylaşma.
- **x.com sayfasının kendisi.** Eklenti sayfanın içinde çalışır. X'in kendi kodu oraya yazılanı, sen elle yazarken olduğu gibi, görebilir ve değiştirebilir.

<a id="gizlilik"></a>

## Gizlilik

- **Bize ait bir sunucu yok.** Program yalnız `127.0.0.1` adresini dinler, bu adrese başka bilgisayarlar ulaşamaz. Kullanım istatistiği de göndermez.
- **Parolan sorulmaz, okunmaz.** Eklenti Chrome'da açık olan oturumu kullanır. Çerez izni yoktur, erişebildiği yerler `x.com` ile X'in iki medya sunucusundan ibarettir.
- **Asistanın okuduğu, asistana gider.** Bir gönderiyi ya da mesajı okumasını istediğinde o metin, sohbette yazdığın her şey gibi yapay zekânın sahibi olan şirkete ulaşır. Özel mesajlarda bunu aklında tut.
- **Web sayfaları ve anahtarı bilmeyen programlar bağlanamaz.** Sunucu ile eklenti, aynı rastgele anahtarı bildiklerini birbirine kanıtlar.
- **Bilgisayarında kalan dosyalar:** anahtar ve ayarlar (`veri\ayar.json`, `eklenti\ayar.js`), günlük sayaç, devre kesicinin durumu, yerel taslaklar, bir de her gönderinin ilk karakterlerini tutan yazma günlüğü. `veri` klasörünü ve `ayar.js` dosyasını kimseyle paylaşma.

## Teknik başvuru

<details>
<summary><b>11 araç</b></summary>

| Araç | İşi | X'i değiştirir mi? |
|---|---|---|
| `x_status` | Bağlantı, hesap, kip, devre kesici, bugünkü sayı, son yazmalar | Hayır |
| `x_read` | Aşağıdaki hedeflerden birini okur | Hayır, ancak konuşmayı açmak okundu işaretler |
| `x_download` | Tek gönderinin medyasını `Downloads\X\<yazar>` klasörüne indirir | Hayır |
| `x_draft` | Yerel taslaklar: `save`, `list`, `show`, `delete` (en çok 100) | Hayır |
| `x_prepare` | Gönderi, zincir, yanıt, alıntı, anket ya da zamanlanmış gönderi önizler | Hayır |
| `x_publish` | Onaylanan önizlemeyi uygular | **Evet** |
| `x_action` | Tek hedefte tek eylem | **Evet** |
| `x_delete_prepare` | Silinecek gönderiyi gösterir | Hayır |
| `x_delete` | Onaylanan gönderiyi kalıcı olarak siler | **Evet** |
| `x_profile_prepare` | Profilin eski ve yeni değerlerini gösterir | Hayır |
| `x_profile_apply` | Onaylanan profil değişikliğini kaydeder | **Evet** |

**`x_action` eylemleri:** `like`, `unlike`, `repost`, `unrepost`, `bookmark`, `unbookmark`, `hide_reply`, `unhide_reply`, `pin`, `unpin`, `follow`, `unfollow`, `mute`, `unmute`, `block`, `unblock`, `list_add`, `list_remove`.

</details>

<details>
<summary><b>Okuma hedefleri</b></summary>

| `target` | Ne okur |
|---|---|
| `home` | Ana akış |
| `@kullanici` | Profil kartı ve gönderiler; `tab`: `posts`, `replies`, `media`, `likes` |
| gönderi bağlantısı | Zincir ve yanıtlar |
| makale bağlantısı | Uzun makale |
| `search:kelime` | Arama; `tab`: `top`, `latest`, `people`, `media`; süzgeçler: `from`, `to`, `since`, `until`, `lang`, `filter`, `exclude`, `min_likes`, `min_reposts`, `min_replies` |
| `followers:@kullanici`, `following:@kullanici` | Kişiler |
| `notifications`, `notifications:mentions`, `notifications:verified` | Bildirimler |
| `bookmarks`, `bookmarks:folders`, `bookmarks:<no>` | Yer işaretleri |
| `lists`, `list:<no>`, `list:<no>:members` | Listeler |
| `dm`, `dm:<konuşma bağlantısı>` | Konuşmalar, bir konuşmanın son mesajları |
| `trends`, `scheduled` | Gündem, zamanlanmış gönderilerin |

`limit` varsayılan olarak 5, en çok 50'dir. Kaldığın yerden sürdürmek için dönen `next` değerini `after` olarak ver.

</details>

<details>
<summary><b>Gönderi yazarken geçerli sınırlar</b></summary>

| Öğe | Sınır |
|---|---|
| Zincir | 25 gönderi |
| Gönderi başına medya | 4 görsel ya da tek GIF veya video |
| Dosya boyutu | JPG, PNG, WebP 5 MB · GIF 15 MB · MP4, MOV 512 MB |
| Alt metin | 1000 karakter, videoda yok |
| Anket | En çok 25 karakterlik 2-4 seçenek, 5 dakika ile 7 gün arası |
| Zamanlama | Yalnız tek gönderi; X zincir, yanıt ve anketi zamanlayamaz |
| Uzunluk | 280 karakterden sonra X Premium gerektiği uyarısı gelir |

</details>

<details>
<summary><b>Komutlar, ortam değişkenleri, dosyalar</b></summary>

| Komut | İşi |
|---|---|
| `x-kopru` | MCP sunucusunu başlatır (bunu asistanın yapar) |
| `x-kopru kur [--hesap <kullanıcıadı>]` | Anahtarı ve eklenti ayarını yazar; yeniden çalıştırılınca anahtar korunur |
| `x-kopru x-kip otomatik\|taslak` | Gönderim kipi |

| Değişken | İşi |
|---|---|
| `XK_SALT_OKUMA=1` | Salt okuma kipi |
| `XK_INDIR` | İndirme klasörü (varsayılan `Downloads\X`) |
| `XK_KOK` | `eklenti` klasörü exe'nin yanında ya da üst klasörlerinde değilse proje klasörü |
| `XK_VERI` | Veri klasörü (varsayılan: proje klasöründeki `veri`) |

Yazmalar arasındaki bekleme, `veri\ayar.json` içindeki `eylem_arasi_sn` alanıyla saniye olarak ayarlanır. Aynı dosyadaki `chrome` nesnesi [Chrome'un kendiliğinden başlatılmasını](KURULUM.md#kendiliginden) belirler.

</details>

<details>
<summary><b>Mimari ve geliştirme</b></summary>

- `src/`: Rust ile yazılmış MCP sunucusu. `x.rs` araçlar, `girdi.rs` girdi denetimi, `kopru.rs` WebSocket köprüsü, `chrome.rs` Chrome'u gizli başlatma, `guvenlik.rs` devre kesici ve günlük, `onay.rs` onaylar.
- `eklenti/`: Manifest V3 eklentisi. `background.js` bağlantı ve pencere, `sayfa.js` sayfada çalışan işlevler.
- Aynı anda birkaç asistan açık olabilir. Portu ilk açılan süreç alır, ötekiler onun üzerinden bağlanır; işler tek X penceresinde sıraya girer.
- Eklenti öğeleri rol ve etiketlerinden bulur. Aradığını bulamazsa başka bir yere tıklamaz, hata verip durur.

```powershell
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
cargo test -- --ignored
node --test test/sayfa_test.mjs test/arka_plan_test.mjs
cargo build --release
node test/uctan_uca.mjs
node test/gercek_eklenti.mjs
```

Bu testler kurgu bir X sayfası kullanır. Geçmeleri, canlı sitenin hâlâ aynı göründüğünü kanıtlamaz.

</details>

<a id="sorun-giderme"></a>

## Sorun giderme

| Gördüğün | Yapacağın |
|---|---|
| Asistanda `x_` araçları yok | Asistanı tümüyle kapatıp aç. Ayarındaki yolun doğru olduğuna bak. Yavaş bir antivirüs denetimi açılış süresini aşabilir, bir kez daha dene |
| PowerShell betik çalıştırmanın devre dışı olduğunu söylüyor | Aynı satırda `claude` yerine `claude.cmd`, `codex` yerine `codex.cmd` yaz |
| `[eklenti_yok]` | Chrome başlatıldı ya da zaten açık ama eklenti bağlanmadı. İletide beklenen profil yazar: eklenti o profilde yüklü ve açık mı bak ya da [profili değiştir](KURULUM.md#kendiliginden) |
| Liste yanıtında `uyari` | X penceresi örtülü ya da küçültülmüştü. Öne getirip yeniden iste |
| "Bağlı değil" yazısı gitmiyor | `x-kopru.exe kur` komutunu yeniden çalıştır, eklenti kartındaki yenileme okuna bas, asistanı yeniden başlat |
| `[yanlis_hesap]` | Başka bir hesap açık. Chrome'da hesap değiştir ya da `kur --hesap` çalıştır |
| `[oturum_yok]` | Eklentinin yüklü olduğu Chrome profilinde x.com'a gir. X'in arayüzü Türkçe ya da İngilizce olmalı |
| `[dolu_taslak]` | X penceresinde yarım bir taslak bekliyor. Gönder ya da sil |
| `[hedef_uyusmuyor]`, `[hedef_dogrulanamadi]` | Açık sayfa ya da yanıt penceresi onaylanan hedefle uyuşmuyor veya hedef görülemedi. Hiçbir şey gönderilmedi. Yeniden hazırlat; yinelerse yanıtı elle yaz ve issue aç |
| `[mesgul]` | Başka bir asistan gönderi hazırlıyor. Biraz sonra yeniden dene |
| `[pin_gerekli]` | X mesaj PIN'ini istiyor. Chrome penceresinde kendin gir |
| `[belirsiz]` | İşlem yapılmış olabilir. Yinelemeden önce X'e bak |
| `[x_engeli]` ya da "devre kesici açık" | X uyarı gösterdi ya da hatalar birikti. Hesabı elle denetle, yazan süre kadar bekle |
| `[bulunamadi]` | X tasarımını değiştirmiş olabilir. [Güncelleme var mı bak](UPDATE.md#guncelleme) ya da issue aç |

**Kaldırma:** `x-kopru` kaydını asistanından sil (`claude mcp remove x-kopru`, `codex mcp remove x-kopru` ya da JSON'daki bölüm), eklentiyi `chrome://extensions` sayfasından kaldır, sonra `x-kopru` klasörünü sil. Ayarlar, taslaklar ve günlük o klasörün içindedir.

<a id="kardes-projeler"></a>

## Kardeş projeler

| Proje | Kimin için | Nasıl çalışır |
|---|---|---|
| [instagram-kopru](https://github.com/yigityildiz0/instagram-kopru) | Instagram'ı yapay zekâ asistanından kullanmak isteyenler | MCP sunucusu + eklenti, port 48241, araçlar `ig_*` |
| **x-kopru** (bu depo) | X'i yapay zekâ asistanından kullanmak isteyenler | MCP sunucusu + eklenti, port 48242, araçlar `x_*` |
| [instagram-paneli](https://github.com/yigityildiz0/instagram-paneli) | Tarayıcıda, yapay zekâsız bir Instagram yan paneli isteyenler | Yalnız eklenti: sunucu da port da yok |

Üçünü birlikte kurabilirsin. İki köprünün portu, anahtarı, klasörü, araç adları ve ortam değişkenleri ayrıdır; her biri kendi sitesinde kendi penceresini açar. Panel ise ikisiyle de konuşmaz.

## Lisans

[MIT](LICENSE) © 2026 yigityildiz0. X, Twitter ve Instagram, sahiplerinin ticari markalarıdır.
