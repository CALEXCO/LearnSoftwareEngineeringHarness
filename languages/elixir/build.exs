# Compiles every module to target/, and checks the syntax of the script with the tests without running it.
File.mkdir_p!("target")

for script <- System.argv() do
  script |> File.read!() |> Code.string_to_quoted!(file: script)
end

case Kernel.ParallelCompiler.compile_to_path(Path.wildcard("**/*.ex"), "target", return_diagnostics: true) do
  {:ok, _modules, _warnings} -> :ok
  {:error, _errors, _warnings} -> System.halt(1)
end
