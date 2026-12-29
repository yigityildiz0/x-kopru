//! Yalnız MCP'ye çıkan veriyi daralt. Onay, taslak ve sayfa komutları tam kalır.
use serde_json::{Value, json};

pub fn temizle(mut v: Value) -> Value {
    ayikla(&mut v);
    // x_draft show çıktısı save'e geri verilebilsin: gönderinin `text` alanı zorunlu.
    if let Some(posts) = v
        .pointer_mut("/content/posts")
        .and_then(Value::as_array_mut)
    {
        for m in posts.iter_mut().filter_map(Value::as_object_mut) {
            m.entry("text").or_insert(json!(""));
        }
    }
    v
}

fn ayikla(v: &mut Value) -> bool {
    match v {
        Value::Null => false,
        Value::String(s) => !s.trim().is_empty(),
        Value::Object(m) => {
            m.retain(|k, x| {
                // ALT dizisinde boş yer atılırsa açıklama başka görsele kayar.
                if matches!(k.as_str(), "alt" | "alt_metin")
                    && let Some(a) = x.as_array()
                {
                    return a.iter().any(|v| v.as_str().is_some_and(|s| !s.is_empty()));
                }
                ayikla(x)
            });
            !m.is_empty()
        }
        Value::Array(a) => {
            a.retain_mut(ayikla);
            !a.is_empty()
        }
        _ => true,
    }
}

pub fn okuma(mut v: Value, tam: bool) -> Value {
    ayikla(&mut v);
    if !tam && kisalt(&mut v, "", false) && v.is_object() {
        v["devam"] = json!(
            "Kısaltılan metin için full=true ile yinele; yine kısaysa gönderi bağlantısını target ver."
        );
    }
    v
}

/// Kısaltılmış metin kaldıysa true. `koru`: zincirin odak gönderisi ve makale parçası
/// (sayfa kendisi böler, `next` verir) burada kesilmez.
fn kisalt(v: &mut Value, alan: &str, koru: bool) -> bool {
    match v {
        Value::Object(m) => {
            let koru = koru || m.contains_key("uzunluk");
            let mut kesildi = m.get("kisaltilmis") == Some(&Value::Bool(true));
            for (k, x) in m {
                kesildi |= kisalt(x, k, koru || k == "post");
            }
            kesildi
        }
        Value::Array(a) => a
            .iter_mut()
            .fold(false, |kesildi, x| kisalt(x, alan, koru) | kesildi),
        Value::String(s)
            if !koru
                && matches!(
                    alan,
                    "text" | "bio" | "baslik" | "alt" | "messages" | "trends"
                ) =>
        {
            let Some((n, _)) = s.char_indices().nth(480) else {
                return false;
            };
            s.truncate(n);
            s.push('…');
            true
        }
        _ => false,
    }
}

#[cfg(test)]
mod testler {
    use super::*;

    #[test]
    fn bos_degerler_ayiklanir_sifir_ve_sira_kalir() {
        let v = json!({"x":[null,"",{},{"a":[]}],"a":false,"b":0,"alt":["","iki"]});
        assert_eq!(temizle(v), json!({"a":false,"b":0,"alt":["","iki"]}));
    }

    #[test]
    fn metin_istege_gore_tam_baglanti_yerinde() {
        let uzun = "ğ".repeat(1600);
        let v = json!({"notifications":[{"url":"https://x.com/a/status/1","text":uzun},
            {"url":"https://x.com/a/status/1","text":"başka bildirim"}],"next": "123"});
        let kisa = okuma(v.clone(), false);
        let harf = |v: &Value| v.as_str().unwrap().chars().count();
        assert_eq!(harf(&kisa["notifications"][0]["text"]), 481);
        // Her öğe kendi bağlantısını taşır: x_action hedefi olarak doğrudan verilebilir.
        assert_eq!(
            kisa["notifications"][1]["url"],
            v["notifications"][1]["url"]
        );
        assert_eq!(kisa["next"], "123");
        assert!(kisa["devam"].as_str().unwrap().contains("full=true"));
        assert_eq!(okuma(v, true)["notifications"][0]["text"], uzun);
    }

    #[test]
    fn odak_gonderi_ve_makale_parcasi_kesilmez() {
        let uzun = "a".repeat(1600);
        let v = okuma(
            json!({"post":{"text":uzun},"yanitlar":[{"text":uzun}]}),
            false,
        );
        assert_eq!(v["post"]["text"], uzun);
        assert_ne!(v["yanitlar"][0]["text"], uzun);
        let makale = json!({"uzunluk":1600,"text":uzun,"baslik":"b"});
        assert_eq!(okuma(makale.clone(), false), makale);
    }
}
