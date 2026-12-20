//! The PC owns the journal. Record only observed transitions, never credentials,
//! complete frames, player handles, demo values or assumed contract outcomes.
use crate::telemetry::Screen;
use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File, OpenOptions},
    io::{self, BufRead, BufReader, Write},
    path::PathBuf,
    time::{SystemTime, UNIX_EPOCH},
};

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Mission {
    pub id: String,
    pub title: String,
    pub giver: String,
    pub objective: String,
    pub done: u32,
    pub total: u32,
    pub end: Option<i64>,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Entry {
    at: u64,
    session: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    balance: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    delta: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    visit: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    mission: Option<Mission>,
}

#[derive(Default)]
struct Current {
    epoch: u64,
    pilot: String,
    session: u64,
    balance: Option<i64>,
    visit: u64,
    mission: Option<Mission>,
}

#[derive(Default)]
pub struct Journal {
    path: Option<PathBuf>,
    entries: Vec<Entry>,
    current: Current,
    warning: bool,
    separator: bool,
}

impl Journal {
    pub fn local() -> Self {
        if cfg!(test) {
            return Self::default();
        }
        let Some(dir) = std::env::var_os("LOCALAPPDATA")
            .or_else(|| std::env::var_os("XDG_DATA_HOME"))
            .map(PathBuf::from)
            .or_else(|| std::env::var_os("HOME").map(|v| PathBuf::from(v).join(".local/share")))
        else {
            return Self {
                warning: true,
                ..Default::default()
            };
        };
        Self::open(dir.join("BridgeOS").join("journal.jsonl"))
    }

    fn open(path: PathBuf) -> Self {
        let mut log = Self {
            path: Some(path.clone()),
            ..Default::default()
        };
        match File::open(path) {
            Ok(file) => {
                let mut reader = BufReader::new(file);
                let mut line = Vec::new();
                loop {
                    line.clear();
                    match reader.read_until(b'\n', &mut line) {
                        Ok(0) => break,
                        Ok(_) => (),
                        Err(_) => {
                            log.warning = true;
                            break;
                        }
                    }
                    log.separator = !line.ends_with(b"\n");
                    if line.iter().all(u8::is_ascii_whitespace) {
                        continue;
                    }
                    match serde_json::from_slice::<Entry>(&line) {
                        Ok(row)
                            if row
                                .balance
                                .as_ref()
                                .is_none_or(|v| v.parse::<i64>().is_ok())
                                && row.delta.as_ref().is_none_or(|v| v.parse::<i128>().is_ok())
                                && row.at <= 8_640_000_000_000_000
                                && row.visit.is_none_or(|v| v <= 8_640_000_000_000_000) =>
                        {
                            log.entries.push(row)
                        }
                        _ => log.warning = true,
                    }
                }
            }
            Err(e) if e.kind() == io::ErrorKind::NotFound => (),
            Err(_) => log.warning = true,
        }
        log
    }

    pub fn page(&self, offset: usize) -> Vec<Entry> {
        self.entries
            .iter()
            .skip(offset)
            .take(256)
            .cloned()
            .collect()
    }

    fn append(&mut self, entry: &Entry) -> io::Result<()> {
        let Some(path) = &self.path else {
            return Ok(());
        };
        if let Some(dir) = path.parent() {
            fs::create_dir_all(dir)?;
        }
        // Isolate a truncated last record from the next successful append.
        let mut bytes = Vec::new();
        if self.separator {
            bytes.push(b'\n');
        }
        serde_json::to_writer(&mut bytes, entry)?;
        bytes.push(b'\n');
        self.separator = true;
        OpenOptions::new()
            .create(true)
            .append(true)
            .open(path)?
            .write_all(&bytes)?;
        self.separator = false;
        Ok(())
    }

    pub fn observe(&mut self, screen: &mut Screen, at: u64) {
        if screen.status != "live" || screen.pilot.is_none() {
            self.current = Current::default();
        } else {
            let pilot = screen.pilot.as_deref().unwrap_or_default();
            let c = &mut self.current;
            if c.epoch != screen.epoch || c.session == 0 || c.pilot != pilot {
                *c = Current {
                    epoch: screen.epoch,
                    pilot: pilot.into(),
                    session: at,
                    ..Default::default()
                };
            }
            screen.session = Some(c.session);
            let mut row = Entry {
                session: c.session,
                at,
                balance: None,
                delta: None,
                visit: None,
                mission: None,
            };
            // Credit value 0 is the SDK's missing-data sentinel. Never
            // calculate a gain or loss across a gap, reconnect or restart.
            let balance = screen
                .balance
                .as_deref()
                .and_then(|v| v.parse::<i64>().ok())
                .filter(|v| *v != 0);
            if let Some(value) = balance
                && balance != c.balance
            {
                row.balance = Some(value.to_string());
                row.delta = c
                    .balance
                    .map(|old| (i128::from(value) - i128::from(old)).to_string());
            }
            c.balance = balance;
            if !screen.mission_pending && c.mission != screen.mission {
                if let Some(m) = &screen.mission {
                    // A definition ID can be reused. Group only an uninterrupted
                    // run of observations, preserving repeated acceptances.
                    if c.mission.as_ref().is_none_or(|old| {
                        old.id != m.id
                            || (m.id.is_empty() && (old.title != m.title || old.giver != m.giver))
                    }) {
                        c.visit = at;
                    }
                    row.visit = Some(c.visit);
                    row.mission = Some(m.clone());
                }
                c.mission = screen.mission.clone();
            }
            if row.balance.is_some() || row.mission.is_some() {
                if self.append(&row).is_err() {
                    self.warning = true;
                }
                self.entries.push(row);
            }
        }
        screen.journal_len = self.entries.len();
        screen.journal_warning = self.warning;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn sample() -> Screen {
        Screen {
            epoch: 1,
            status: "live",
            pilot: Some("private-pilot".into()),
            balance: Some("1500".into()),
            mission: Some(Mission {
                title: "Transport".into(),
                id: "a".into(),
                objective: "Abholen".into(),
                ..Default::default()
            }),
            ..Default::default()
        }
    }
    #[test]
    fn only_observed_changes_survive_restart() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("journal.jsonl");
        let mut j = Journal::open(path.clone());
        let mut s = sample();
        s.status = "demo";
        j.observe(&mut s, 1);
        assert!(!path.exists());
        s.status = "live";
        j.observe(&mut s, 2);
        j.observe(&mut s, 3);
        s.balance = Some("1700".into());
        s.mission_pending = true;
        s.mission = None;
        j.observe(&mut s, 4);
        s.mission_pending = false;
        s.mission = sample().mission;
        s.mission.as_mut().unwrap().objective = "Abliefern".into();
        j.observe(&mut s, 5);
        s.mission = None;
        j.observe(&mut s, 6);
        s.mission = sample().mission;
        j.observe(&mut s, 7);
        let mut reread = Journal::open(path.clone());
        assert_eq!(reread.entries.len(), 4);
        assert_eq!(reread.entries[1].delta.as_deref(), Some("200"));
        assert_eq!(reread.entries[2].visit, Some(2));
        assert_eq!(reread.entries[3].visit, Some(7));
        assert!(!fs::read_to_string(path).unwrap().contains("private-pilot"));
        reread.observe(&mut sample(), 8);
        assert_eq!(reread.entries.last().unwrap().delta, None);
    }

    #[test]
    fn partial_last_entry_leaves_other_records_intact() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("journal.jsonl");
        Journal::open(path.clone()).observe(&mut sample(), 1);
        OpenOptions::new()
            .append(true)
            .open(&path)
            .unwrap()
            .write_all(b"{\"at\":")
            .unwrap();
        let mut log = Journal::open(path.clone());
        assert!(log.warning);
        log.observe(&mut sample(), 2);
        let reopened = Journal::open(path);
        assert_eq!(reopened.entries.len(), 2);
        assert_eq!(reopened.page(1)[0].at, 2);
    }

    #[test]
    fn gaps_and_session_changes_do_not_create_payments() {
        let mut j = Journal::default();
        let mut s = sample();
        j.observe(&mut s, 1);
        s.balance = Some("0".into());
        j.observe(&mut s, 2);
        s.balance = Some("4000".into());
        j.observe(&mut s, 3);
        s.status = "stale";
        j.observe(&mut s, 4);
        s.status = "live";
        s.balance = Some("7000".into());
        j.observe(&mut s, 5);
        s.epoch += 1;
        s.balance = Some("15000".into());
        j.observe(&mut s, 6);
        s.pilot = Some("different".into());
        s.balance = Some("9007199254740993".into());
        j.observe(&mut s, 7);
        assert!(j.entries.iter().all(|e| e.delta.is_none()));
        s.balance = Some("9007199254740991".into());
        j.observe(&mut s, 8);
        assert_eq!(j.entries.last().unwrap().delta.as_deref(), Some("-2"));
    }
}
