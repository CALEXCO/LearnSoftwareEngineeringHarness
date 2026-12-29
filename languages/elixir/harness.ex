defmodule Harness do
  defmodule Failure do
    defexception [:message]
  end

  # In words of 8 bytes: 64 MB. With more, endless recursion takes too long to fill it on a slow computer
  @max_memory 8_000_000

  @doc "Runs one case in its own process. It fails by calling expect or fail."
  def check(name, verify) do
    IO.puts("\n@@case #{name}")
    parent = self()

    {pid, monitor} =
      :erlang.spawn_opt(fn -> send(parent, {:result, self(), run(verify)}) end, [
        :monitor,
        {:max_heap_size, %{size: @max_memory, kill: true, error_logger: false}}
      ])

    result =
      receive do
        {:result, ^pid, result} -> result
        {:DOWN, ^monitor, _, _, :killed} -> "your code used too much memory. Is the base case of the recursion missing?"
        {:DOWN, ^monitor, _, _, reason} -> "the process of your code ended: #{Exception.format_exit(reason)}"
      end

    Process.demonitor(monitor, [:flush])
    IO.puts(if result == :pass, do: "\n@@pass", else: "\n@@fail #{String.replace(result, ~r/\s*\n\s*/, " ")}")
  end

  @doc "Makes the case fail and explains why."
  def fail(message), do: raise(Failure, message: message)

  @doc "Compares with ===, so 5 and 5.0 are different."
  def expect(what, expected, actual) do
    if actual !== expected do
      fail("#{what}: expected #{inspect(expected)}, got #{inspect(actual)}")
    end
  end

  def finish, do: IO.puts("\n@@end")

  defp run(verify) do
    verify.()
    :pass
  rescue
    e in Failure -> e.message
    e -> "your code raised #{inspect(e.__struct__)}: #{Exception.message(e)}"
  catch
    kind, value -> "your code ended with #{kind}: #{inspect(value)}"
  end
end
