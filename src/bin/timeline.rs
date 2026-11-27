use std::{io, path::PathBuf};

use chrono::{Datelike, Local, Timelike, Duration, NaiveDate};
use crossterm::{
    event::{self, Event, KeyCode, KeyEventKind, MouseButton, MouseEventKind},
    execute,
};
use ratatui::{
    layout::{Constraint, Layout, Rect},
    style::{Color, Style},
    symbols::Marker,
    text::Line,
    widgets::{
        canvas::Canvas,
        Block, Paragraph,
    },
    DefaultTerminal, Frame,
};

// TODO: Implement interactive block selection and duration/end-hour adjustment logic
#[allow(dead_code)]
struct TimelineBlock {
    id: u64,
    date: String,
    done: bool,
    title: String,
    start_hour: f64,
    end_hour: f64,
    color: Color,
}

impl TimelineBlock {
    // Duration in hours
    #[allow(dead_code)]
    fn duration(&self) -> f64 {
        self.end_hour - self.start_hour
    }

    // Set a new duration by stretching the end hour forward (keeping start fixed)
    #[allow(dead_code)]
    fn set_duration(&mut self, new_duration: f64) {
        self.end_hour = self.start_hour + new_duration.max(0.25); // Minimum 15 mins
    }
}

struct App {
    running: bool,
    scroll_start: f64,   // hour at left edge of the visible window (0.0 to 336.0, spanning 2 weeks)
    visible_hours: f64,  // number of hours visible in the window
    blocks: Vec<TimelineBlock>,
    selected_block: Option<usize>,
    block_row: u16,
    block_x: u16,
    block_width: u16,
    view_start: f64,
    view_end: f64,
    add_input: Option<String>,
    status_message: Option<String>,
}

impl App {
    fn new() -> io::Result<Self> {
        let now_h = Self::now_hour_offset();
        let blocks = load_blocks()?;

        Ok(Self {
            running: true,
            scroll_start: (now_h - 4.0).clamp(0.0, 336.0 - 8.0),
            visible_hours: 8.0,
            blocks,
            selected_block: None,
            block_row: 0,
            block_x: 0,
            block_width: 0,
            view_start: 0.0,
            view_end: 0.0,
            add_input: None,
            status_message: None,
        })
    }

    // "Now" is always anchored at the exact middle of the 2-week window (168.0 hours)
    fn now_hour_offset() -> f64 {
        168.0
    }

    // Move by a small fraction of the visible range; at close zoom this is only a few minutes.
    fn horizontal_scroll_step(&self) -> f64 {
        (self.visible_hours * 0.02).max(1.0 / 60.0)
    }

    fn run(&mut self, terminal: &mut DefaultTerminal) -> io::Result<()> {
        while self.running {
            terminal.draw(|frame| self.draw(frame))?;
            self.handle_events()?;
        }
        Ok(())
    }

    fn draw(&mut self, frame: &mut Frame) {
        let area = frame.area();
        let chunks = Layout::vertical([
            Constraint::Length(1), // title
            Constraint::Length(1), // month span
            Constraint::Length(1), // days
            Constraint::Length(1), // hours
            Constraint::Length(1), // minutes
            Constraint::Length(3), // timeline rectangle
            Constraint::Length(1), // now arrow
            Constraint::Length(1), // now time
            Constraint::Min(3),    // lower rectangle, fills remaining height
        ])
        .split(area);

        let now = Local::now();
        let title_text = format!("Timeline — {} {}", now.format("%B"), now.year());
        let title = Paragraph::new(Line::from(title_text).centered())
            .style(Style::default().fg(Color::Cyan));
        frame.render_widget(title, chunks[0]);

        self.render_ruler(
            frame,
            chunks[1], // month span
            chunks[2], // days
            chunks[3], // hours
            chunks[4], // minutes
            chunks[5], // timeline rectangle
            chunks[6], // arrow
            chunks[7], // live time label
        );

        let (panel_title, panel_text) = if let Some(input) = &self.add_input {
            (
                " Add block ",
                format!("Title, start HH:MM, end HH:MM: {}_", input),
            )
        } else if let Some(index) = self.selected_block {
            if let Some(block) = self.blocks.get(index) {
                let now = Local::now();
                let start_time = now + Duration::seconds(
                    ((block.start_hour - 168.0) * 3600.0) as i64,
                );
                let end_time = now + Duration::seconds(
                    ((block.end_hour - 168.0) * 3600.0) as i64,
                );
                let duration_minutes = (block.duration() * 60.0).round() as i64;
                (
                    " Block information ",
                    format!(
                        "{}  |  Start: {}  End: {}  Duration: {}h {}m",
                        block.title,
                        start_time.format("%H:%M"),
                        end_time.format("%H:%M"),
                        duration_minutes / 60,
                        duration_minutes % 60,
                    ),
                )
            } else {
                (" Block information ", String::new())
            }
        } else {
            (
                " Block information ",
                self.status_message.clone().unwrap_or_default(),
            )
        };

        let panel = Block::bordered().title(panel_title);
        let panel_inner = panel.inner(chunks[8]);
        frame.render_widget(panel, chunks[8]);
        frame.render_widget(
            Paragraph::new(panel_text).style(Style::default().fg(Color::Yellow)),
            panel_inner,
        );
    }

    fn render_ruler(
        &mut self,
        frame: &mut Frame,
        month_span_area: Rect,
        days_area: Rect,
        hours_area: Rect,
        minutes_area: Rect,
        box_area: Rect,
        arrow_area: Rect,
        label_area: Rect,
    ) {
        if box_area.width < 4 || box_area.height < 3 {
            return;
        }

        let max_visible = 336.0; // 2 weeks total
        let visible_hours = self.visible_hours.clamp(1.0, max_visible);
        self.visible_hours = visible_hours;

        let max_start = (max_visible - visible_hours).max(0.0);
        let start = self.scroll_start.clamp(0.0, max_start);
    
        let end = start + visible_hours;
        self.scroll_start = start; // keep state in sync after clamp

        // Clear layout rows explicitly
        frame.render_widget(Paragraph::new(""), month_span_area);
        frame.render_widget(Paragraph::new(""), days_area);
        frame.render_widget(Paragraph::new(""), hours_area);
        frame.render_widget(Paragraph::new(""), minutes_area);

        // Canvas box
        let canvas = Canvas::default()
            .block(Block::bordered())
            .x_bounds([start, end])
            .y_bounds([0.0, 1.0])
            .marker(Marker::HalfBlock)
            .paint(|_ctx| {});

        frame.render_widget(canvas, box_area);

        let buf = frame.buffer_mut();
        let inner_w_u = box_area.width.saturating_sub(2);

        // Draw schedule blocks inside the canvas border, on its inner row.
        let block_row = box_area.y + box_area.height / 2;
        self.block_row = block_row;
        self.block_x = box_area.x + 1;
        self.block_width = inner_w_u;
        self.view_start = start;
        self.view_end = end;

        for block in &self.blocks {
            // Clip each block to the visible time range before converting it to columns.
            let clipped_start = block.start_hour.max(start);
            let clipped_end = block.end_hour.min(end);

            if clipped_end <= clipped_start {
                continue;
            }

            // Floor the left edge and ceil the right edge so short blocks remain visible.
            let start_col = (((clipped_start - start) / visible_hours)
                * inner_w_u as f64)
                .floor()
                .clamp(0.0, inner_w_u as f64) as u16;
            let end_col = (((clipped_end - start) / visible_hours)
                * inner_w_u as f64)
                .ceil()
                .clamp(0.0, inner_w_u as f64) as u16;

            let width = end_col.saturating_sub(start_col);
            if width == 0 {
                continue;
            }

            let display_text = if width >= block.title.len() as u16 + 2 {
                format!("┤{}├", block.title)
            } else if width >= 2 {
                "──".to_string()
            } else {
                "─".to_string()
            };

            let print_col = box_area.x + 1 + start_col;
            let truncated: String = display_text.chars().take(width as usize).collect();
            buf.set_string(
                print_col,
                block_row,
                truncated,
                Style::default().fg(block.color),
            );
        }

        // Determine step in minutes for clean clock alignment
        let step_minutes: i64 = if visible_hours > 168.0 {
            1440
        } else if visible_hours > 72.0 {
            720
        } else if visible_hours > 24.0 {
            360
        } else if visible_hours > 6.0 {
            60
        } else if visible_hours > 2.0 {
            30
        } else if visible_hours > 1.0 {
            15
        } else if visible_hours > 0.5 {
            10
        } else {
            5
        };

        let show_hours = visible_hours <= 72.0;
        let show_minutes = visible_hours <= 6.0;

        let now_real = Local::now();
        let now_h = 168.0;

        let start_time = now_real + Duration::seconds(((start - 168.0) * 3600.0) as i64);
        let end_time = now_real + Duration::seconds(((end - 168.0) * 3600.0) as i64);

        let total_secs_start = start_time.timestamp();
        let step_secs = step_minutes * 60;
        let aligned_secs = (total_secs_start / step_secs) * step_secs;
        let mut current_time = chrono::DateTime::from_timestamp(aligned_secs, 0)
            .map(|dt| dt.with_timezone(&Local))
            .unwrap_or(start_time);

        while current_time + Duration::seconds(step_secs) < start_time {
            current_time = current_time + Duration::seconds(step_secs);
        }

        let mut samples = Vec::new();
        while current_time <= end_time + Duration::seconds(step_secs) {
            let diff_secs = current_time.timestamp() - now_real.timestamp();
            let h = 168.0 + (diff_secs as f64 / 3600.0);
            if h >= 0.0 && h <= 336.0 {
                let frac = (h - start) / (end - start);
                let col_in_inner =
                    ((inner_w_u as f64 * frac).round() as u16).min(inner_w_u.saturating_sub(1));
                let col = box_area.x + 1 + col_in_inner;
                samples.push((col, current_time, h));
            }
            current_time = current_time + Duration::seconds(step_secs);
        }

        // Check if there are multiple months across the view
        let first_time = samples.first().map(|s| s.1);
        let last_time = samples.last().map(|s| s.1);
        let multiple_months = if let (Some(ft), Some(lt)) = (first_time, last_time) {
            ft.month() != lt.month() || ft.year() != lt.year()
        } else {
            false
        };

        if multiple_months {
            let mut current_month = None;
            let mut span_start_col: u16 = 0;
            let mut span_end_col: u16 = 0;

            for &(col, target_time, _) in &samples {
                let m = (target_time.month(), target_time.year());
                if Some(m) != current_month {
                    if let Some(cm) = current_month {
                        let sample_time = samples.iter().find(|s| (s.1.month(), s.1.year()) == cm).unwrap().1;
                        let span_text = format!("{} {}", sample_time.format("%B"), sample_time.year());
                        let len = span_text.len() as u16;
                        let center_col: u16 = (span_start_col + span_end_col) / 2;
                        let print_col = center_col.saturating_sub(len / 2);
                        if print_col >= month_span_area.x && print_col + len <= month_span_area.x + month_span_area.width {
                            buf.set_string(print_col, month_span_area.y, span_text, Style::default().fg(Color::Green));
                        }
                    }
                    current_month = Some(m);
                    span_start_col = col;
                }
                span_end_col = col;
            }
            if let Some(cm) = current_month {
                let sample_time = samples.iter().rev().find(|s| (s.1.month(), s.1.year()) == cm).unwrap().1;
                let span_text = format!("{} {}", sample_time.format("%B"), sample_time.year());
                let len = span_text.len() as u16;
                let center_col: u16 = (span_start_col + span_end_col) / 2;
                let print_col = center_col.saturating_sub(len / 2);
                if print_col >= month_span_area.x && print_col + len <= month_span_area.x + month_span_area.width {
                    buf.set_string(print_col, month_span_area.y, span_text, Style::default().fg(Color::Green));
                }
            }
        }

        let mut drawn_day_cols: Vec<(u16, u16)> = Vec::new();
        let mut drawn_hour_cols: Vec<(u16, u16)> = Vec::new();
        let mut drawn_minute_cols: Vec<(u16, u16)> = Vec::new();
        let mut drawn_dates: Vec<String> = Vec::new();

        for &(col, target_time, _h) in &samples {
            let date_str = target_time.format("%Y-%m-%d").to_string();

            if !drawn_dates.contains(&date_str) {
                drawn_dates.push(date_str);
                let day_text = format!("{}", target_time.day());
                let day_len = day_text.len() as u16;
                let print_col = col.saturating_sub(day_len / 2);
                let end_col = print_col + day_len;

                let overlaps = drawn_day_cols.iter().any(|&(s, e)| print_col < e + 2 && end_col + 2 > s);

                if !overlaps && print_col >= days_area.x && end_col <= days_area.x + days_area.width {
                    drawn_day_cols.push((print_col, end_col));
                    buf.set_string(
                        print_col,
                        days_area.y,
                        day_text,
                        Style::default().fg(Color::Yellow),
                    );
                }
            }

            let is_hour_boundary = target_time.minute() == 0;
            if show_hours && (step_minutes >= 60 || is_hour_boundary) {
                let hour_text = format!("{:02}", target_time.hour());
                let hour_len = hour_text.len() as u16;
                let print_col_hour = col.saturating_sub(hour_len / 2);
                let end_col_hour = print_col_hour + hour_len;

                let hour_overlaps = drawn_hour_cols.iter().any(|&(s, e)| print_col_hour < e + 2 && end_col_hour + 2 > s);

                if !hour_overlaps && print_col_hour >= hours_area.x && end_col_hour <= hours_area.x + hours_area.width {
                    drawn_hour_cols.push((print_col_hour, end_col_hour));
                    buf.set_string(
                        print_col_hour,
                        hours_area.y,
                        hour_text,
                        Style::default().fg(Color::Gray),
                    );
                }
            }

            if show_minutes {
                let min_text = format!("{:02}", target_time.minute());
                let min_len = min_text.len() as u16;
                let print_col_min = col.saturating_sub(min_len / 2);
                let end_col_min = print_col_min + min_len;

                let min_overlaps = drawn_minute_cols.iter().any(|&(s, e)| print_col_min < e + 2 && end_col_min + 2 > s);

                if !min_overlaps && print_col_min >= minutes_area.x && end_col_min <= minutes_area.x + minutes_area.width {
                    drawn_minute_cols.push((print_col_min, end_col_min));
                    buf.set_string(
                        print_col_min,
                        minutes_area.y,
                        min_text,
                        Style::default().fg(Color::DarkGray),
                    );
                }
            }
        }

        if now_h < start || now_h > end {
            return;
        }
        let frac = (now_h - start) / (end - start);
        let col_in_inner =
            ((inner_w_u as f64 * frac).floor() as u16).min(inner_w_u.saturating_sub(1));
        let col = box_area.x + 1 + col_in_inner;

        let bottom_y = box_area.y + box_area.height - 1;
        let style = Style::default().fg(Color::Red);

        let now_time_str = now_real.format("%H:%M").to_string();
        let time_len = now_time_str.len() as u16;
        let print_col_time = col.saturating_sub(time_len / 2);

        buf.set_string(col, bottom_y, "┬", style);
        buf.set_string(col, arrow_area.y, "▼", style);
        if print_col_time >= label_area.x && print_col_time + time_len <= label_area.x + label_area.width {
            buf.set_string(print_col_time, label_area.y, now_time_str, style);
        }
    }

    fn handle_events(&mut self) -> io::Result<()> {
        if event::poll(std::time::Duration::from_millis(50))? {
            match event::read()? {
                Event::Key(key) => {
                    if key.kind == KeyEventKind::Press {
                        if let Some(mut input) = self.add_input.take() {
                            match key.code {
                                KeyCode::Esc => {}
                                KeyCode::Backspace => { input.pop(); self.add_input = Some(input); }
                                KeyCode::Enter => {
                                    let parts: Vec<&str> = input.split(',').map(str::trim).collect();
                                    if parts.len() == 3 {
                                        let parse_time = |v: &str| -> Option<f64> {
                                            let mut it = v.split(':');
                                            let h: f64 = it.next()?.parse().ok()?;
                                            let m: f64 = it.next()?.parse::<u32>().ok()? as f64;
                                            if it.next().is_some() || h >= 24.0 || m >= 60.0 { return None; }
                                            Some(h + m / 60.0)
                                        };
                                        if let (Some(start), Some(end)) = (parse_time(parts[1]), parse_time(parts[2])) {
                                            let now = Local::now();
                                            let now_day = now.hour() as f64 + now.minute() as f64 / 60.0;
                                            let raw_start_offset = start - now_day;
                                            let mut start_offset = raw_start_offset;
                                            if start_offset < -12.0 { start_offset += 24.0; }
                                            let mut end_offset = end - now_day;
                                            if end_offset < start_offset { end_offset += 24.0; }
                                            if !parts[0].is_empty() && end_offset > start_offset {
                                                let candidate_start = 168.0 + start_offset;
                                                let candidate_end = 168.0 + end_offset;
                                                let conflict = self.blocks.iter().find(|block| {
                                                    candidate_start < block.end_hour
                                                        && block.start_hour < candidate_end
                                                });

                                                if let Some(block) = conflict {
                                                    self.status_message = Some(format!(
                                                        "Time conflict with '{}' — choose another time.",
                                                        block.title
                                                    ));
                                                } else {
                                                    let today = Local::now().date_naive();
                                                    let start_date = if raw_start_offset < -12.0 {
                                                        today + Duration::days(1)
                                                    } else {
                                                        today
                                                    };
                                                    let start_hour = start;
                                                    let end_hour = if end < start { end + 24.0 } else { end };
                                                    let id = self.blocks.iter().map(|b| b.id).max().unwrap_or(0) + 1;
                                                    let date = start_date.format("%Y-%m-%d").to_string();

                                                    append_block_record(
                                                        id,
                                                        &date,
                                                        start_hour,
                                                        end_hour,
                                                        parts[0],
                                                        false,
                                                    )?;

                                                    self.blocks.push(TimelineBlock {
                                                        id,
                                                        date,
                                                        done: false,
                                                        title: parts[0].to_string(),
                                                        start_hour: candidate_start,
                                                        end_hour: candidate_end,
                                                        color: Color::Cyan,
                                                    });
                                                    self.status_message = Some("Block added.".to_string());
                                                }
                                            } else {
                                                self.status_message = Some(
                                                    "Invalid block. Use a valid start and later end time.".to_string(),
                                                );
                                            }
                                        }
                                    }
                                }
                                KeyCode::Char(c) => { input.push(c); self.add_input = Some(input); }
                                _ => { self.add_input = Some(input); }
                            }
                            return Ok(());
                        }
                        match key.code {
                            KeyCode::Char('q') | KeyCode::Esc => self.running = false,
                            KeyCode::Char('a') => { self.add_input = Some(String::new()); self.status_message = None; self.selected_block = None; },
                            KeyCode::Left | KeyCode::Char('h') => {
                                let step = self.horizontal_scroll_step();
                                self.scroll_start = (self.scroll_start - step).max(0.0);
                            }
                            KeyCode::Right | KeyCode::Char('l') => {
                                let step = self.horizontal_scroll_step();
                                let max = (336.0 - self.visible_hours).max(0.0);
                                self.scroll_start = (self.scroll_start + step).min(max);
                            }
                            _ => {}
                        }
                    }
                }
                Event::Mouse(mouse) => {
                    let old_visible = self.visible_hours;
                    let center = self.scroll_start + old_visible / 2.0;

                    match mouse.kind {
                        MouseEventKind::Down(MouseButton::Left) => {
                            if mouse.row == self.block_row
                                && mouse.column >= self.block_x
                                && mouse.column < self.block_x + self.block_width
                                && self.block_width > 0
                            {
                                let fraction = (mouse.column - self.block_x) as f64
                                    / self.block_width as f64;
                                let hour = self.view_start
                                    + fraction * (self.view_end - self.view_start);
                                self.selected_block = self.blocks.iter().position(|block| {
                                    hour >= block.start_hour && hour < block.end_hour
                                });
                            } else {
                                self.selected_block = None;
                            }
                        }
                        MouseEventKind::ScrollUp => {
                            self.visible_hours = (self.visible_hours - 4.0).max(1.0);
                            self.scroll_start = center - self.visible_hours / 2.0;
                            let max_start = (336.0 - self.visible_hours).max(0.0);
                            self.scroll_start = self.scroll_start.clamp(0.0, max_start);
                        }
                        MouseEventKind::ScrollDown => {
                            self.visible_hours = (self.visible_hours + 4.0).min(336.0);
                            self.scroll_start = center - self.visible_hours / 2.0;
                            let max_start = (336.0 - self.visible_hours).max(0.0);
                            self.scroll_start = self.scroll_start.clamp(0.0, max_start);
                        }
                        MouseEventKind::ScrollLeft => {
                            let step = self.horizontal_scroll_step();
                            let max_start = (336.0 - self.visible_hours).max(0.0);
                            self.scroll_start = (self.scroll_start - step).clamp(0.0, max_start);
                        }
                        MouseEventKind::ScrollRight => {
                            let step = self.horizontal_scroll_step();
                            let max_start = (336.0 - self.visible_hours).max(0.0);
                            self.scroll_start = (self.scroll_start + step).min(max_start);
                        }
                        _ => {}
                    }
                }
                _ => {}
            }
        }
        Ok(())
    }
}


fn blocks_path() -> io::Result<PathBuf> {
    let home = std::env::var_os("HOME")
        .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, "HOME is not set"))?;
    Ok(PathBuf::from(home).join("YZ/data/blocks.json"))
}

fn load_blocks() -> io::Result<Vec<TimelineBlock>> {
    let path = blocks_path()?;
    let contents = match std::fs::read_to_string(path) {
        Ok(contents) => contents,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(error),
    };

    let now = Local::now();
    let today = now.date_naive();
    let now_hour = now.hour() as f64
        + now.minute() as f64 / 60.0
        + now.second() as f64 / 3600.0;

    let mut blocks = Vec::new();
    for (line_number, line) in contents.lines().enumerate() {
        if line.trim().is_empty() {
            continue;
        }

        let value: serde_json::Value = serde_json::from_str(line).map_err(|error| {
            io::Error::new(
                io::ErrorKind::InvalidData,
                format!("invalid JSON on blocks.json line {}: {error}", line_number + 1),
            )
        })?;

        let id = value["id"].as_u64().unwrap_or(0);
        let date = value["date"].as_str().unwrap_or("").to_string();
        let title = value["title"].as_str().unwrap_or("").to_string();
        let start = value["start_hour"].as_f64().unwrap_or(0.0);
        let end = value["end_hour"].as_f64().unwrap_or(start);
        let done = value["done"].as_bool().unwrap_or(false);

        let block_date = NaiveDate::parse_from_str(&date, "%Y-%m-%d").map_err(|error| {
            io::Error::new(
                io::ErrorKind::InvalidData,
                format!("invalid date on blocks.json line {}: {error}", line_number + 1),
            )
        })?;
        let day_offset = (block_date - today).num_days() as f64;
        let relative_start = 168.0 + day_offset * 24.0 + start - now_hour;
        let relative_end = 168.0 + day_offset * 24.0 + end - now_hour;

        blocks.push(TimelineBlock {
            id,
            date,
            done,
            title,
            start_hour: relative_start,
            end_hour: relative_end,
            color: if done { Color::DarkGray } else { Color::Cyan },
        });
    }

    Ok(blocks)
}

fn append_block_record(
    id: u64,
    date: &str,
    start_hour: f64,
    end_hour: f64,
    title: &str,
    done: bool,
) -> io::Result<()> {
    use std::io::Write;

    let path = blocks_path()?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let record = serde_json::json!({
        "id": id,
        "date": date,
        "start_hour": start_hour,
        "end_hour": end_hour,
        "title": title,
        "done": done,
    });

    let mut file = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)?;
    writeln!(file, "{}", record)?;
    Ok(())
}

fn main() -> io::Result<()> {
    execute!(io::stdout(), crossterm::event::EnableMouseCapture)?;
    let mut terminal = ratatui::init();
    let mut app = App::new()?;
    let res = app.run(&mut terminal);
    ratatui::restore();
    execute!(io::stdout(), crossterm::event::DisableMouseCapture)?;
    res
}
