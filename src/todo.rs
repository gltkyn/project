//! Todos, stored through the librarian as an append-only stream: every change
//! appends a full snapshot of the task, and the newest snapshot per id wins.

use crate::librarian::{Librarian, Result};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

pub const OPEN: &str = "Open";
pub const COMPLETED: &str = "Completed";
pub const DELETED: &str = "Deleted";

/// Scheduling metadata is optional on older and terminal-created tasks.
/// A diary source identifies the original entry by file and byte offset.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Plan {
    pub source: Option<String>,
    pub minutes: Option<u32>,
    pub earliest: Option<chrono::DateTime<chrono::Local>>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Todo {
    pub id: String,
    pub todo: String,
    #[serde(default)]
    pub info: String,
    pub status: String,
    /// Ids of tasks that finish together with this one.
    #[serde(default)]
    pub blocks: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub plan: Option<Plan>,
}

impl Todo {
    pub fn is_open(&self) -> bool {
        self.status == OPEN
    }
}

/// "3" -> "todo-3"; anything else is left as typed.
pub fn normalize_id(s: &str) -> String {
    let s = s.trim();
    if !s.is_empty() && s.chars().all(|c| c.is_ascii_digit()) {
        format!("todo-{s}")
    } else {
        s.to_string()
    }
}

/// Newest snapshot per id, in order of first appearance. Unreadable lines are skipped.
pub fn fold(lines: &[String]) -> Vec<Todo> {
    let mut items: Vec<Todo> = vec![];
    let mut index: HashMap<String, usize> = HashMap::new();
    for t in lines
        .iter()
        .filter_map(|l| serde_json::from_str::<Todo>(l).ok())
    {
        match index.get(&t.id) {
            Some(&i) => items[i] = t,
            None => {
                index.insert(t.id.clone(), items.len());
                items.push(t);
            }
        }
    }
    items
}

pub fn all(lib: &Librarian) -> Result<Vec<Todo>> {
    Ok(fold(&lib.lines()?))
}

fn save(lib: &Librarian, t: &Todo) -> Result<()> {
    lib.append(&serde_json::to_string(t).map_err(|e| e.to_string())?)
}

pub fn add(lib: &Librarian, text: &str, info: &str) -> Result<Todo> {
    let text = text.trim();
    if text.is_empty() {
        return Err("Task description is empty.".into());
    }
    let t = Todo {
        id: lib.next_id()?,
        todo: text.to_string(),
        info: info.trim().to_string(),
        status: OPEN.into(),
        blocks: vec![],
        plan: None,
    };
    save(lib, &t)?;
    Ok(t)
}

/// Change a task's status in `items`. Completing a task also completes the open
/// tasks in its `blocks`. Returns the changed tasks, the asked one first.
pub fn apply_status(items: &mut [Todo], id: &str, status: &str) -> Result<Vec<Todo>> {
    let first = items
        .iter()
        .position(|t| t.id == id)
        .ok_or_else(|| format!("No task {id}."))?;
    items[first].status = status.to_string();
    let mut changed = vec![items[first].clone()];

    if status == COMPLETED {
        let mut stack = items[first].blocks.clone();
        while let Some(b) = stack.pop() {
            if let Some(i) = items.iter().position(|t| t.id == b && t.is_open()) {
                items[i].status = COMPLETED.into();
                stack.extend(items[i].blocks.clone());
                changed.push(items[i].clone());
            }
        }
    }
    Ok(changed)
}

pub fn set_status(lib: &Librarian, id: &str, status: &str) -> Result<Todo> {
    let mut items = all(lib)?;
    let changed = apply_status(&mut items, id, status)?;
    for t in &changed {
        save(lib, t)?;
    }
    Ok(changed[0].clone())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn t(id: &str, blocks: &[&str]) -> Todo {
        Todo {
            id: id.into(),
            todo: id.into(),
            info: String::new(),
            status: OPEN.into(),
            plan: None,
            blocks: blocks.iter().map(|s| s.to_string()).collect(),
        }
    }

    #[test]
    fn normalizes_ids() {
        assert_eq!(normalize_id("3"), "todo-3");
        assert_eq!(normalize_id(" todo-7 "), "todo-7");
        assert_eq!(normalize_id(""), "");
    }

    #[test]
    fn fold_keeps_newest_snapshot() {
        let mut a = t("todo-1", &[]);
        let first = serde_json::to_string(&a).unwrap();
        a.status = COMPLETED.into();
        let lines = vec![first, "junk".into(), serde_json::to_string(&a).unwrap()];
        let items = fold(&lines);
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].status, COMPLETED);
    }

    #[test]
    fn completing_finishes_blocks_but_not_removing() {
        let mut items = vec![
            t("todo-1", &["todo-2"]),
            t("todo-2", &["todo-3"]),
            t("todo-3", &[]),
        ];
        let changed = apply_status(&mut items, "todo-1", COMPLETED).unwrap();
        assert_eq!(changed.len(), 3);
        assert!(items.iter().all(|x| x.status == COMPLETED));

        let mut items = vec![t("todo-1", &["todo-2"]), t("todo-2", &[])];
        apply_status(&mut items, "todo-1", DELETED).unwrap();
        assert!(items[1].is_open());
    }

    #[test]
    fn unknown_id_is_an_error() {
        assert!(apply_status(&mut [], "todo-9", COMPLETED).is_err());
    }
}
