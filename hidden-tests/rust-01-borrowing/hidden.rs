mod borrowing;
mod harness;

use harness::check;

fn compare(text: &str, want: Option<&str>) -> Result<(), String> {
    let got = borrowing::longest_word(text);
    if got == want {
        return Ok(());
    }
    Err(format!("longest_word({text:?}): expected {want:?}, got {got:?}"))
}

fn main() {
    check("finds the longest word", || compare("a quick fox", Some("quick")));
    check("returns the first word when there is a tie", || compare("one two six", Some("one")));
    check("a single word", || compare("hello", Some("hello")));
    check("ignores extra whitespace", || compare("  hi \n there  ", Some("there")));
    check("counts characters, not bytes", || compare("été four", Some("four")));
    check("empty text", || compare("", None));
    check("only spaces", || compare("   ", None));
    harness::end();
}
