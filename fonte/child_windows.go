package main

import (
	"os/exec"
	"syscall"
)

func hideChild(c *exec.Cmd) {
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000}
}

func lowerSpeechPriority(c *exec.Cmd) { c.SysProcAttr.CreationFlags |= 0x00004000 } // BELOW_NORMAL_PRIORITY_CLASS
