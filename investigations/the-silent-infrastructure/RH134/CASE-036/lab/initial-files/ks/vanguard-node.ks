#version=RHEL10
text
url --url="https://satellite.vanguard.internal/rhel10/os"
rootpw --plaintext QuietPulseDefault1!
selinux --disabled
firewall --disabled
%packages
@^minimal-environment
%end
