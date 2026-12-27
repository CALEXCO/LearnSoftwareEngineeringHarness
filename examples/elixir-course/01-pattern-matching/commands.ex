defmodule Commands do
  @doc "Turns what the user types into data."
  @spec parse(String.t()) :: :list | {:add, String.t()} | {:done, integer()} | {:error, atom()}
  def parse(text) do
    # TODO: write your solution
    _ = text
    nil
  end
end
