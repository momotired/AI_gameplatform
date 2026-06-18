"use client";

import { FormEvent, useState } from "react";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { Select } from "@/components/Select";
import { Textarea } from "@/components/Textarea";
import { genres, styles } from "@/lib/validations";

export function CreateGameForm() {
  const [message, setMessage] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("AI game generation will be implemented in the next milestone.");
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      {message ? <div className="rounded-md bg-cyan-50 px-4 py-3 text-sm font-medium text-cyan-800">{message}</div> : null}
      <Input label="Game title" name="title" placeholder="Cosmic Runner" />
      <Textarea label="Game idea prompt" name="prompt" placeholder="Describe the mini game you want to create." />
      <div className="grid gap-5 sm:grid-cols-2">
        <Select label="Genre" name="genre" options={[...genres]} />
        <Select label="Style" name="style" options={[...styles]} />
      </div>
      <Button type="submit">Generate Game</Button>
    </form>
  );
}
