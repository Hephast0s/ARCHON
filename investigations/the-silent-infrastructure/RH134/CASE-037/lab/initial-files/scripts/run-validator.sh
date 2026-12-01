#!/usr/bin/env bash
podman run -d --privileged -v /:/host -v /var/lib/val:/data registry.internal/validator:latest
