compare = fn text, want ->
  fn -> Harness.expect("Commands.parse(#{inspect(text)})", want, Commands.parse(text)) end
end

Harness.check("lists the tasks", compare.("list", :list))
Harness.check("adds a task with its full title", compare.("add buy milk", {:add, "buy milk"}))
Harness.check("rejects an empty title", compare.("add ", {:error, :empty_title}))
Harness.check("completes a task by its number", compare.("done 12", {:done, 12}))
Harness.check("rejects a number followed by letters", compare.("done 3x", {:error, :invalid_number}))
Harness.check("rejects text instead of a number", compare.("done milk", {:error, :invalid_number}))
Harness.check("rejects an unknown command", compare.("remove 3", {:error, :unknown_command}))
Harness.finish()
