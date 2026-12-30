//go:build !windows

package main

import "os/exec"

func hideChild(c *exec.Cmd) {}

func lowerSpeechPriority(c *exec.Cmd) {}
