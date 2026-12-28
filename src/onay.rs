//! Tek kullanımlık, süreli onay kimlikleri (önizle → kullanıcı onayı → uygula).

use anyhow::Result;
use std::collections::HashMap;
use tokio::sync::Mutex;

use crate::depo;

const OMUR: u64 = 900;

pub struct Onaylar<T>(Mutex<HashMap<String, (u64, T)>>);

impl<T> Default for Onaylar<T> {
    fn default() -> Self {
        Self(Mutex::new(HashMap::new()))
    }
}

impl<T> Onaylar<T> {
    pub async fn ekle(&self, deger: T) -> Result<String> {
        let kimlik = format!("onay_{}", depo::rastgele_hex(8)?);
        let simdi = depo::simdi();
        let mut h = self.0.lock().await;
        h.retain(|_, (z, _)| simdi - *z < OMUR);
        h.insert(kimlik.clone(), (simdi, deger));
        Ok(kimlik)
    }

    /// Kimliği tüketir; süresi dolmuşsa boş döner.
    pub async fn al(&self, kimlik: &str) -> Option<T> {
        let (z, deger) = self.0.lock().await.remove(kimlik)?;
        (depo::simdi() - z < OMUR).then_some(deger)
    }
}
